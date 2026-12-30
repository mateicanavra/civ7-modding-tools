import { spyOn } from "bun:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Civ7LocalClient } from "@civ7/local-api/client";
import { serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { canonicalValueDigest, SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";
import { fileNameForConfigId } from "@swooper/swooper-physics/authoring";
import { startDaemon } from "../../server.js";
import { saveWorkspace, settledSave } from "./shared.js";

const id = "swooper-earthlike";
async function open(client: Civ7LocalClient, count: number) {
  const { serverInstanceId, serverStartedAt } = await client.operations.current({});
  const { configs, incomplete } = await client.authoring.mapConfigs({});
  assert(!incomplete);
  const opened = configs.find((config) => config.id === id);
  assert(opened);
  const edit = JSON.parse(JSON.stringify(opened));
  const mesh = edit.config["foundation-mantle"].mesh.computeMesh.config;
  assert.equal(mesh.plateCount, 28);
  mesh.plateCount = count;
  return {
    origin: { serverInstanceId, serverStartedAt },
    intent: "current" as const,
    canonicalConfig: serializeMapConfigEnvelope(edit),
    startingCopy: { digest: canonicalValueDigest(opened), mustExist: true },
  };
}

// A failed Save must not replace even byte-identical files.
async function snapshot(path: string) {
  const info = await stat(path, { bigint: true });
  const bytes = await readFile(path);
  return {
    ino: info.ino,
    changed: info.ctimeNs,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

/** Both editors started at 28. B settles before A sends anything. */
export async function verifyStartingCopy() {
  const f = await saveWorkspace();
  const installed = join(f.config.modsDirectory, SWOOPER_PHYSICS_MOD_ID);
  const source = join(f.catalog, fileNameForConfigId(id));
  async function physical() {
    const names = (await readdir(installed, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort();
    assert.equal(names.length, 8);
    return Promise.all([source, ...names].map(snapshot));
  }
  let daemon: Awaited<ReturnType<typeof startDaemon>> | undefined;
  try {
    daemon = await startDaemon(f.config);
    const a = f.connect(daemon.origin),
      b = f.connect(daemon.origin);
    const older = await open(a, 30),
      first = await open(b, 29);
    assert.deepEqual(older.startingCopy, first.startingCopy);
    const idB = randomUUID(),
      idA = randomUUID();
    const lookupB = { requestId: idB, expected: first };
    const lookupA = { requestId: idA, expected: older };
    const { origin, canonicalConfig, intent } = older;
    // Reject a legacy blind Current before it can create a receipt.
    const blind = { requestId: idA, origin, canonicalConfig, intent };
    await assert.rejects(a.saveDeploy.start(blind as Parameters<typeof a.saveDeploy.start>[0]), {
      code: "BAD_REQUEST",
    });
    await assert.rejects(a.saveDeploy.status({ requestId: idA }), { code: "NOT_FOUND" });

    await b.saveDeploy.start({ requestId: idB, ...first });
    const complete = await settledSave(b, lookupB);
    assert.equal(complete.status, "complete");
    assert.deepEqual(JSON.parse(await readFile(source, "utf8")), first.canonicalConfig);
    await f.verifyInstalled(id);
    const before = await physical();

    await a.saveDeploy.start({ requestId: idA, ...older });
    const conflict = await settledSave(a, lookupA);
    assert.deepEqual(conflict, {
      requestId: idA,
      status: "failed",
      phase: "failed",
      ok: false,
      safeFailureCategory: "source-conflict",
      saved: false,
      deployed: false,
      recoveryActions: ["edit-config"],
    });
    assert.deepEqual(await physical(), before);

    await daemon.stop();
    daemon = await startDaemon(f.config);
    const next = f.connect(daemon.origin);
    const { serverInstanceId, serverStartedAt } = await next.operations.current({});
    assert.notEqual(serverInstanceId, origin.serverInstanceId);
    assert.deepEqual(await next.saveDeploy.status(lookupA), conflict);
    assert.deepEqual(await next.saveDeploy.status(lookupB), complete);
    assert.deepEqual(await next.saveDeploy.status({ requestId: idA }), conflict);
    for (const startingCopy of [
      { ...older.startingCopy, digest: canonicalValueDigest(first.canonicalConfig) },
      { ...older.startingCopy, mustExist: false },
    ]) {
      const changed = { ...older, startingCopy };
      await assert.rejects(next.saveDeploy.status({ requestId: idA, expected: changed }), {
        code: "NOT_FOUND",
      });
      await assert.rejects(next.saveDeploy.start({ requestId: idA, ...changed }), {
        code: "CONFLICT",
      });
    }
    assert.deepEqual(await physical(), before);

    const copy = { ...older.canonicalConfig, id: "river-trial", name: "River Trial" };
    const expected = {
      origin: { serverInstanceId, serverStartedAt },
      intent: "create" as const,
      canonicalConfig: copy,
    };
    const requestId = randomUUID();
    await next.saveDeploy.start({ requestId, ...expected });
    assert.equal((await settledSave(next, { requestId, expected })).status, "complete");
    assert.deepEqual(
      JSON.parse(await readFile(join(f.catalog, fileNameForConfigId(copy.id)), "utf8")),
      copy
    );
    assert.deepEqual(await snapshot(source), before[0]);
    await f.verifyInstalled(id);
    await f.verifyInstalled(copy.id);
    assert.deepEqual(await next.saveDeploy.status(lookupA), conflict);
    assert.equal(f.peer.connections(), 0);
    console.log(
      "Two-editor Current verified. Saved 29 retained, stale 30 refused, exact recovery and Save As preserved both maps."
    );
  } finally {
    try {
      await daemon?.stop();
    } finally {
      await f.cleanup();
    }
  }
}

/** The losing writer must preserve a late edit and keep the same answer after restart. */
export async function verifyContestedRollback() {
  const f = await saveWorkspace();
  const target = join(f.catalog, fileNameForConfigId(id));
  const installed = join(f.config.modsDirectory, SWOOPER_PHYSICS_MOD_ID);
  const editor = join(f.config.repoRoot, "editor");
  let daemon: Awaited<ReturnType<typeof startDaemon>> | undefined;
  try {
    daemon = await startDaemon(f.config);
    const client = f.connect(daemon.origin);
    const expected = await open(client, 29);
    const peer = await open(client, 30);
    await writeFile(editor, JSON.stringify(peer.canonicalConfig));
    const { ino, sha256 } = await snapshot(editor);
    const requestId = randomUUID();
    const request = { requestId, ...expected };
    const lookup = { requestId, expected };
    const rename = fs.renameSync;
    let promotions = 0;
    let replacements = 0;
    const fault = spyOn(fs, "renameSync").mockImplementation((from, to) => {
      if (to === installed && basename(String(from)) === "incoming") {
        promotions++;
        throw new Error("failed promotion");
      }
      if (from === target && promotions === 1) {
        rename(editor, target);
        replacements++;
      }
      rename(from, to);
    });
    try {
      await client.saveDeploy.start(request);
      const receipt = await settledSave(client, lookup);
      assert.deepEqual(receipt, {
        requestId,
        ok: false,
        status: "failed",
        phase: "failed",
        safeFailureCategory: "cleanup",
        recoveryActions: ["inspect-deploy-output"],
      });
      const retained = await snapshot(target);
      assert.equal(retained.ino, ino);
      assert.equal(retained.sha256, sha256);
      await daemon.stop();
      daemon = await startDaemon(f.config);
      const next = f.connect(daemon.origin);
      assert.deepEqual(await next.saveDeploy.status(lookup), receipt);
      assert.deepEqual(await next.saveDeploy.start(request), receipt);
      assert.deepEqual(await snapshot(target), retained);
      assert.equal(promotions, 1);
      assert.equal(replacements, 1);
      assert.equal(f.peer.connections(), 0);
    } finally {
      fault.mockRestore();
    }
  } finally {
    await daemon?.stop();
    await f.cleanup();
  }
}
