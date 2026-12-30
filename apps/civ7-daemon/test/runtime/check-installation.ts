import { spyOn } from "bun:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { lstat, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Civ7LocalClient, createLocalClient } from "@civ7/local-api/client";
import { serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import { canonicalValueDigest, SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";
import { fileNameForConfigId } from "@swooper/swooper-physics/authoring";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { startDaemon } from "../../server.js";
import * as sources from "../../src/runtime/adapters/swooper-map-config-source.js";
import { saveWorkspace, settledSave } from "./shared.js";

type Check = Civ7LocalClient["saveDeploy"]["checkInstallation"];
type Copy = Parameters<Check>[0];

// Include parent change times so even a temporary claim or staging entry is observable.
async function snapshot(root: string) {
  const entries = [];
  for (const name of ["", ...(await readdir(root, { recursive: true })).sort()]) {
    const path = join(root, name);
    const { ino, ctimeNs } = await lstat(path, { bigint: true });
    entries.push([name, ino, ctimeNs]);
  }
  return entries;
}

function authored(id: string, plates: number) {
  const value = JSON.parse(
    JSON.stringify(standardMapConfigs.find((c) => c.id === "swooper-earthlike"))
  );
  value.id = id;
  value.name = id;
  value.config["foundation-mantle"].mesh.computeMesh.config.plateCount = plates;
  return serializeMapConfigEnvelope(value);
}

/** Set up with real Saves. Then inspect from a fresh daemon with no operation storage. */
export async function verifyInstallationCheck() {
  const f = await saveWorkspace();
  const { repoRoot, modsDirectory } = f.config;
  const a = authored("river-a", 29),
    b = authored("river-b", 30);
  const stable = join(modsDirectory, SWOOPER_PHYSICS_MOD_ID);
  const source = join(f.catalog, fileNameForConfigId(b.id));
  const installed = join(stable, "maps", b.id + ".js");
  const coordinationRoot = join(repoRoot, "empty-history");
  async function inspect(
    reader: Civ7LocalClient,
    copy: Copy,
    result: Awaited<ReturnType<Check>>["result"]
  ) {
    const before = await snapshot(repoRoot);
    const observed = await reader.saveDeploy.checkInstallation(copy);
    assert.equal(observed.result, result);
    assert.equal(new Date(observed.observedAt).toISOString(), observed.observedAt);
    assert.deepEqual(await snapshot(repoRoot), before);
    assert.equal(f.peer.connections(), 0);
    return observed;
  }
  try {
    const writer = await startDaemon(f.config);
    try {
      const client = f.connect(writer.origin);
      const { serverInstanceId, serverStartedAt } = await client.operations.current({});
      for (const canonicalConfig of [a, b]) {
        const requestId = randomUUID();
        await client.saveDeploy.start({
          requestId,
          canonicalConfig,
          origin: { serverInstanceId, serverStartedAt },
          intent: "create",
        });
        assert.equal((await settledSave(client, { requestId })).status, "complete");
        await f.verifyInstalled(canonicalConfig.id);
      }
    } finally {
      await writer.stop();
    }
    const daemon = await startDaemon({ ...f.config, coordinationRoot });
    try {
      const reader = f.connect(daemon.origin);
      const { configs } = await reader.authoring.mapConfigs({});
      function opened(configId: string) {
        const config = configs.find((c) => c.id === configId);
        assert(config);
        return { configId, digest: canonicalValueDigest(config) };
      }
      const first = opened(a.id),
        second = opened(b.id);
      assert.equal(first.digest, canonicalValueDigest(a));
      assert.equal(second.digest, canonicalValueDigest(b));
      const guest = createLocalClient({ url: daemon.origin + "/rpc" });
      const before = await snapshot(repoRoot);
      await assert.rejects(guest.saveDeploy.checkInstallation(second), { code: "UNAUTHORIZED" });
      await assert.rejects(
        reader.saveDeploy.checkInstallation({ ...second, ...{ path: "elsewhere" } }),
        { code: "BAD_REQUEST" }
      );
      assert.deepEqual(await snapshot(repoRoot), before);
      await inspect(reader, first, "differs");
      const match = await inspect(reader, second, "matches");
      await inspect(reader, first, "differs");
      assert(!(await readdir(repoRoot)).includes("empty-history"));
      const current = await reader.operations.current({});
      assert.equal(match.serverInstanceId, current.serverInstanceId);
      assert.equal(match.serverStartedAt, current.serverStartedAt);
      assert.deepEqual(current.saveDeploy, { active: null, recent: [] });

      // An independent writer can publish and roll back a provisional source
      // entirely between two idle checks. The reader must retain its first observation.
      const saved = await readFile(source);
      const read = sources.readProjectCatalog;
      let sawProvisional = false;
      const overlap = spyOn(sources, "readProjectCatalog").mockImplementation(async (...args) => {
        const writer = tryAcquireInstallation(modsDirectory);
        assert(writer);
        try {
          await writeFile(source, JSON.stringify({ ...b, name: "Provisional" }));
          const observed = await read(...args);
          sawProvisional = observed === null;
          return observed;
        } finally {
          try {
            await writeFile(source, saved);
          } finally {
            writer.release();
          }
        }
      });
      try {
        const interrupted = await reader.saveDeploy.checkInstallation(second);
        assert(sawProvisional);
        assert.equal(interrupted.result, "unavailable");
        assert.deepEqual(await readFile(source), saved);
      } finally {
        overlap.mockRestore();
      }
      await inspect(reader, second, "matches");

      const unchanged = await readFile(installed);
      const compact = JSON.stringify(b) + "\n";
      assert.notEqual(createHash("sha256").update(compact).digest("hex"), second.digest);
      await writeFile(source, compact);
      await inspect(reader, second, "matches");
      await writeFile(source, JSON.stringify({ ...b, description: "A newer project copy" }));
      const held = tryAcquireInstallation(modsDirectory);
      assert(held);
      try {
        // Another daemon may still roll back the changed source.
        await inspect(reader, second, "unavailable");
      } finally {
        held.release();
      }
      await inspect(reader, second, "source-changed");
      assert.deepEqual(await readFile(installed), unchanged);
      await writeFile(source, compact);
      const menu = join(stable, "config/config.xml");
      const original = await readFile(menu);
      await writeFile(menu, Buffer.concat([original, Buffer.from(" ")]));
      await inspect(reader, second, "differs");
      assert.deepEqual(await readFile(installed), unchanged);
      await writeFile(menu, original);
      await inspect(reader, second, "matches");
      const sibling = join(f.catalog, fileNameForConfigId("swooper-earthlike"));
      const siblingBytes = await readFile(sibling);
      const siblingConfig = JSON.parse(siblingBytes.toString("utf8"));
      siblingConfig.config["foundation-mantle"].mesh.computeMesh.config.plateCount = 31;
      await writeFile(sibling, JSON.stringify(siblingConfig));
      await inspect(reader, second, "differs");
      await rm(sibling);
      await inspect(reader, second, "unavailable");
      await writeFile(sibling, siblingBytes);
      await rm(source);
      await inspect(reader, second, "source-changed");
      await writeFile(source, "{");
      await inspect(reader, second, "unavailable");
      await writeFile(source, compact);
      await rename(f.catalog, f.catalog + "-away");
      await inspect(reader, second, "unavailable");
      await rename(f.catalog + "-away", f.catalog);
      await rename(modsDirectory, modsDirectory + "-away");
      await inspect(reader, second, "unavailable");
    } finally {
      await daemon.stop();
    }
    const missing = await startDaemon({ ...f.config, coordinationRoot });
    try {
      await inspect(
        f.connect(missing.origin),
        { configId: b.id, digest: canonicalValueDigest(b) },
        "unavailable"
      );
    } finally {
      await missing.stop();
    }
    assert(!(await readdir(repoRoot)).includes("Mods"));
    console.log(
      "Installation check: A29 differed, B30 matched, A29 differed. No history required, writes or Tuner."
    );
  } finally {
    await f.cleanup();
  }
}
