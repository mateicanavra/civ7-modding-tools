import { spyOn } from "bun:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Civ7LocalClient, createLocalClient } from "@civ7/local-api/client";
import { SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";
import { fileNameForConfigId, MAP_CONFIG_CATALOG_IDS } from "@swooper/swooper-physics/authoring";
import { validateCanonicalMapConfig } from "@swooper/swooper-physics/standard/map-config";
import { startDaemon } from "../../server.js";
import * as sources from "../../src/runtime/adapters/map-config-source.js";
import { invokeCli } from "./cli.js";
import { checkProgram } from "./installed-script.js";

const sourceRoot = fileURLToPath(new URL("../../../../", import.meta.url));

// Save-only acceptance needs no Controller build. Count any unexpected Tuner connection.
export async function offlinePeer() {
  let connections = 0;
  const peer = createServer((socket) => {
    connections++;
    socket.destroy();
  });
  await new Promise<void>((resolve, reject) =>
    peer.once("error", reject).listen(0, "127.0.0.1", resolve)
  );
  const address = peer.address();
  assert(address && typeof address !== "string");
  return { port: address.port, connections: () => connections, close: () => peer.close() };
}

export async function settledSave(
  api: Civ7LocalClient,
  lookup: Parameters<Civ7LocalClient["saveDeploy"]["status"]>[0]
) {
  const deadline = Date.now() + 5000;
  let receipt = await api.saveDeploy.status(lookup);
  while (receipt.status === "running") {
    assert(Date.now() < deadline, "Save did not settle");
    await Bun.sleep(10);
    receipt = await api.saveDeploy.status(lookup);
  }
  return receipt;
}

export async function saveWorkspace(
  token = randomUUID().toString(),
  controller?: { port: number; connections(): number; close(): void }
) {
  await mkdir(join(sourceRoot, ".scratch"), { recursive: true });
  const root = await realpath(await mkdtemp(join(sourceRoot, ".scratch", "shared-save-")));
  const modsDirectory = join(root, "Mods");
  const catalog = join(root, "packages/swooper-physics/src/maps/configs");
  await mkdir(catalog, { recursive: true });
  const members = MAP_CONFIG_CATALOG_IDS.map(fileNameForConfigId).sort();
  for (const name of members)
    await copyFile(
      join(sources.mapConfigDirectory(sourceRoot, "standard"), name),
      join(catalog, name)
    );
  await mkdir(modsDirectory);
  const peer = controller ?? (await offlinePeer());
  const config = {
    repoRoot: root,
    modsDirectory,
    coordinationRoot: join(root, "state"),
    port: 0,
    token,
    tunerPort: peer.port,
  };
  function connect(origin: string) {
    return createLocalClient({
      url: origin + "/rpc",
      headers: { authorization: "Bearer " + token },
    });
  }
  async function verifyInstalled(configId: string, mods = modsDirectory) {
    const source = join(catalog, fileNameForConfigId(configId));
    const { canonicalConfig } = validateCanonicalMapConfig({
      fileName: fileNameForConfigId(configId),
      raw: JSON.parse(await readFile(source, "utf8")),
    });
    const installed = join(mods, SWOOPER_PHYSICS_MOD_ID, "maps", configId + ".js");
    const program = join(sourceRoot, "packages/map-realization/dist/program.json");
    const { programSha256 } = JSON.parse(await readFile(program, "utf8"));
    checkProgram(await readFile(installed, "utf8"), canonicalConfig, programSha256);
  }
  async function cleanup() {
    if (!controller) peer.close();
    await rm(root, { recursive: true, force: true });
  }
  return { catalog, config, members, peer, connect, cleanup, verifyInstalled };
}

/** The browser session owns its simulated Controller across the offline and live phases. */
export async function sharedFixture(
  token = randomUUID().toString(),
  controller?: { port: number; connections(): number; close(): void },
  configId: "studio-current" | "river-trial" = "studio-current"
) {
  return holdSave(await saveWorkspace(token, controller), configId, startDaemon);
}

export async function holdSave(
  workspace: Awaited<ReturnType<typeof saveWorkspace>>,
  configId: "studio-current" | "river-trial",
  start: (config: typeof workspace.config) => ReturnType<typeof startDaemon>
) {
  const { catalog, config, members, peer, connect } = workspace;
  const { modsDirectory } = config;
  const source = join(catalog, fileNameForConfigId(configId));
  const held = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let attempts = 0;
  // Hold a real catalog read after admission. The daemon uses its production
  // renderer and installer, including across restart and a second binding.
  const read = sources.readDeploymentCatalog;
  const pending = spyOn(sources, "readDeploymentCatalog").mockImplementation(
    async (directory, revision) => {
      attempts++;
      assert.equal(directory, catalog);
      assert.equal(revision.configId, configId);
      const result = await read(directory, revision);
      assert.equal(
        createHash("sha256")
          .update(await readFile(source))
          .digest("hex"),
        revision.sourceSha256
      );
      held.resolve();
      await release.promise;
      return result;
    }
  );
  const verifyInstalled = (mods: string) => workspace.verifyInstalled(configId, mods);
  async function cleanup() {
    pending.mockRestore();
    await workspace.cleanup();
  }
  const daemon = await start(config).catch(async (error) => {
    await cleanup();
    throw error;
  });
  const client = connect(daemon.origin);
  const cli = (args: string[], code: number) => invokeCli(config, daemon.origin, args, code);
  type Current = Awaited<ReturnType<typeof client.operations.current>>;
  async function current(): Promise<Current> {
    const response = await cli(["operations", "current"], 0);
    assert.equal(response.ok, true);
    return response.result;
  }
  async function verifyHeld(requestId: string) {
    const deadline = setTimeout(
      () => held.reject(new Error("Save never reached the catalog read.")),
      5000
    );
    try {
      await held.promise;
    } finally {
      clearTimeout(deadline);
    }
    const fromBrowser = await client.operations.current({});
    const fromCli = await current();
    assert.equal(fromCli.serverInstanceId, fromBrowser.serverInstanceId);
    assert.equal(fromCli.serverStartedAt, fromBrowser.serverStartedAt);
    assert.deepEqual(fromCli.saveDeploy.active, fromBrowser.saveDeploy.active);
    assert.equal(fromCli.saveDeploy.active?.requestId, requestId);
    assert.equal(fromCli.saveDeploy.active.phase, "deploying");
    const conflict = await cli(["autoplay", "--action", "start", "--turns", "1"], 1);
    assert.equal(conflict.ok, false);
    assert.equal(conflict.result.status, "refused");
    assert.equal(conflict.result.dispatch, "not-dispatched");
    assert.equal(conflict.result.reason, "active-operation-conflict");
    assert.equal(attempts, 1);
    assert.equal(peer.connections(), 0);
    return { serverInstanceId: fromCli.serverInstanceId, serverStartedAt: fromCli.serverStartedAt };
  }
  async function verifyComplete(requestId: string) {
    const state = await current();
    assert.equal(state.saveDeploy.active, null);
    const receipt = state.saveDeploy.recent.find((item) => item.requestId === requestId);
    assert.equal(receipt?.status, "complete");
    assert.equal(receipt.saved, true);
    assert.equal(receipt.deployed, true);
    await verifyInstalled(modsDirectory);
    assert.equal(peer.connections(), 0);
    assert.equal(attempts, 1);
  }
  return {
    config,
    client,
    connect,
    daemon,
    members,
    verifyInstalled,
    catalog,
    source,
    held: held.promise,
    attempts: () => attempts,
    connections: peer.connections,
    cli,
    verifyHeld,
    verifyComplete,
    release: () => release.resolve(),
    async close() {
      release.resolve();
      try {
        await daemon.stop();
      } finally {
        await cleanup();
      }
    },
  };
}
