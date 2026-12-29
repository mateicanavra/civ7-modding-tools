import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createLocalClient } from "@civ7/local-api/client";
import { serializeMapConfigEnvelope } from "@swooper/mapgen-config";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { startDaemon } from "../../server.js";
import { sharedFixture } from "./shared.js";
import { expectBusy } from "./sibling.js";
import { verifyLocalTrace } from "./telemetry.js";

const f = await sharedFixture();
const { client, daemon } = f;
const requestId = randomUUID();
const canonicalConfig = serializeMapConfigEnvelope({
  ...standardMapConfigs[0],
  id: "studio-current",
});
const save = { requestId, canonicalConfig, intent: "current" as const };
try {
  const guest = createLocalClient({ url: daemon.origin + "/rpc" });
  await assert.rejects(guest.saveDeploy.start(save), { code: "UNAUTHORIZED" });
  await assert.rejects(client.saveDeploy.start({ ...save, ...{ actor: "invented" } }), {
    code: "BAD_REQUEST",
  });
  await assert.rejects(client.control.setupConfig({}), { code: "SERVICE_UNAVAILABLE" });
  await assert.rejects(client.authoring.recipeDag({ recipeId: "../injected" }), {
    code: "NOT_FOUND",
  });
  const dag = await client.authoring.recipeDag({ recipeId: "mod-swooper-maps/standard" });
  assert(dag.stages.length > 0);
  await assert.rejects(
    client.runInGame.start({
      canonicalConfig,
      seed: "43",
      gameSeed: "47",
      worldSettings: { mapSize: "MAPSIZE_STANDARD" },
      setupConfig: {
        gameOptions: {},
        mapOptions: {},
        playerOptions: [{ playerId: 0, options: {} }],
      },
    }),
    (error: unknown) => {
      assert(error instanceof Error && "code" in error && "data" in error);
      assert.equal(error.code, "SERVICE_UNAVAILABLE");
      const data = error.data;
      assert(
        data &&
          typeof data === "object" &&
          "requestId" in data &&
          typeof data.requestId === "string"
      );
      assert.deepEqual(data, {
        requestId: data.requestId,
        beforeWrite: true,
        safeFailureCategory: "dependency-unavailable",
        recoveryActions: [],
      });
      return true;
    }
  );
  assert.deepEqual(await readdir(f.catalog), []);
  const state = await client.operations.current({});
  const abort = new AbortController();
  const events = await client.studio.eventsWatch({}, { signal: abort.signal });
  const first = await events.next();
  assert(!first.done && first.value.type === "hello");
  assert.equal(first.value.serverInstanceId, state.serverInstanceId);
  assert.equal(f.connections(), 0);
  const opening = await client.saveDeploy.start(save);
  assert.equal(opening.requestId, requestId);
  const event = await events.next();
  assert(!event.done && event.value.type === "operation");
  abort.abort();
  await f.verifyHeld(requestId);
  const fixed = { ...f.config, port: Number(new URL(daemon.origin).port) };
  await expectBusy(fixed);
  const stop = daemon.stop();
  assert.equal(stop, daemon.stop());
  try {
    await assert.rejects(client.saveDeploy.start({ ...save, requestId: randomUUID() }), {
      code: "UNAUTHORIZED",
    });
    await expectBusy(fixed);
    assert.equal(f.connections(), 0);
    assert.equal(f.attempts(), 1);
  } finally {
    f.release();
    await stop;
  }

  const next = await startDaemon(fixed, f.produce);
  const expected = { canonicalConfig, intent: save.intent };
  try {
    const restored = f.connect(next.origin);
    const after = await restored.operations.current({});
    assert.notEqual(after.serverInstanceId, state.serverInstanceId);
    const complete = await restored.saveDeploy.status({ requestId, expected });
    assert.equal(complete.status, "complete");
    await assert.rejects(
      restored.saveDeploy.status({
        requestId,
        expected: { ...expected, intent: "create" },
      }),
      { code: "NOT_FOUND" }
    );
    assert.deepEqual(await restored.saveDeploy.start(save), complete);
    await f.verifyComplete(requestId);
  } finally {
    await next.stop();
  }

  const repoRoot = join(fixed.repoRoot, "different-source");
  await mkdir(repoRoot);
  const other = await startDaemon({ ...fixed, repoRoot }, f.produce);
  try {
    const changed = f.connect(other.origin);
    await assert.rejects(changed.saveDeploy.status({ requestId, expected }), { code: "NOT_FOUND" });
    await assert.rejects(changed.saveDeploy.start(save), { code: "CONFLICT" });
    assert.deepEqual((await changed.operations.current({})).saveDeploy.recent, []);
    assert.deepEqual(await readdir(repoRoot), []);
    assert.equal(f.attempts(), 1);
    assert.equal(f.connections(), 0);
  } finally {
    await other.stop();
  }
  await verifyLocalTrace(fixed, f.connect, requestId);
  assert.equal(f.connections(), 0);
  console.log(
    "Shared Save verified: authenticated CLI and Local API client, exclusion through drain, restart, one install, source-scoped recovery and zero Tuner connections."
  );
} finally {
  await f.close();
}
