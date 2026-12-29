import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalClient } from "@civ7/local-api/client";
import { STUDIO_CATALOG_DIRECTORY, SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";
import { startDaemon } from "../../server.js";
import type { ProducerInvocation } from "../../src/runtime/adapters/maps/producer.js";

import { invokeCli } from "./cli.js";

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

/** The browser session owns its simulated Controller across the offline and live phases. */
export async function sharedFixture(
  token = randomUUID().toString(),
  controller?: { port: number; connections(): number; close(): void },
  configId: "studio-current" | "river-trial" = "studio-current"
) {
  await mkdir(join(sourceRoot, ".scratch"), { recursive: true });
  const root = await realpath(await mkdtemp(join(sourceRoot, ".scratch", "shared-save-")));
  const modsDirectory = join(root, "Mods");
  const catalog = join(root, "packages/swooper-physics/src/maps/configs");
  const source = join(catalog, `${configId}.config.json`);
  await mkdir(catalog, { recursive: true });
  await mkdir(modsDirectory);
  const held = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let attempts = 0;
  const peer = controller ?? (await offlinePeer());
  const config = {
    repoRoot: root,
    modsDirectory,
    coordinationRoot: join(root, "state"),
    port: 0,
    token,
    tunerPort: peer.port,
  };
  const installed = join(modsDirectory, SWOOPER_PHYSICS_MOD_ID, "fixture.xml");
  async function produce(invocation: ProducerInvocation) {
    attempts++;
    assert.equal(invocation.cwd, root);
    assert(invocation.args.includes("swooper-physics-mod:build:studio-deploy"));
    assert.equal(invocation.env.CIV7_LOCAL_API_TOKEN, undefined);
    assert.equal(invocation.env.SWOOPER_STUDIO_DEPLOY_MODS_DIR, undefined);
    assert.equal(invocation.env.SWOOPER_STUDIO_DEPLOY_CONFIG_ID, configId);
    const bytes = await readFile(source);
    const sourceSha256 = createHash("sha256").update(bytes).digest("hex");
    assert.equal(sourceSha256, invocation.env.SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256);
    held.resolve();
    await release.promise;
    const tree = join(root, "apps/swooper-physics-map-mod", STUDIO_CATALOG_DIRECTORY);
    await mkdir(tree, { recursive: true });
    await writeFile(join(tree, "fixture.xml"), bytes);
    await writeFile(
      tree + ".json",
      JSON.stringify({
        mode: "studio",
        saved: { configId, sourceSha256 },
        files: [{ path: "fixture.xml", sha256: sourceSha256 }],
      })
    );
  }
  async function cleanup() {
    if (!controller) peer.close();
    await rm(root, { recursive: true, force: true });
  }
  const daemon = await startDaemon(config, produce).catch(async (error) => {
    await cleanup();
    throw error;
  });
  function connect(origin: string) {
    return createLocalClient({
      url: origin + "/rpc",
      headers: { authorization: "Bearer " + token },
    });
  }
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
      () => held.reject(new Error("Save never reached the fixture builder.")),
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
    assert.deepEqual(await readFile(installed), await readFile(source));
    assert.equal(peer.connections(), 0);
    assert.equal(attempts, 1);
  }
  return {
    config,
    client,
    connect,
    daemon,
    produce,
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
