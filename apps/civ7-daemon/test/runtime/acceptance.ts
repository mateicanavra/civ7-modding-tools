import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createLocalClient } from "@civ7/local-api/client";
import { serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { canonicalValueDigest, SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { startDaemon } from "../../server.js";
import { verifyInstallationCheck } from "./check-installation.js";
import { verifyContestedRollback, verifyStartingCopy } from "./current-save.js";
import { verifyMapConfigs } from "./map-configs.js";
import { settledSave, sharedFixture } from "./shared.js";
import { expectBusy } from "./sibling.js";
import { verifyStudioAuthority } from "./studio-authority.js";
import { verifyLocalTrace } from "./telemetry.js";

await verifyStudioAuthority();
await verifyMapConfigs();
await verifyInstallationCheck();
await verifyStartingCopy();
await verifyContestedRollback();
const f = await sharedFixture();
const { client, daemon } = f;
const requestId = randomUUID();
const canonicalConfig = serializeMapConfigEnvelope({
  ...standardMapConfigs[0],
  id: "studio-current",
});
try {
  const state = await client.operations.current({});
  const origin = {
    serverInstanceId: state.serverInstanceId,
    serverStartedAt: state.serverStartedAt,
  };
  const startingCopy = { digest: canonicalValueDigest(canonicalConfig), mustExist: false };
  const save = { requestId, canonicalConfig, intent: "current" as const, origin, startingCopy };
  const guest = createLocalClient({ url: daemon.origin + "/rpc" });
  await assert.rejects(guest.saveDeploy.start(save), { code: "UNAUTHORIZED" });
  await assert.rejects(client.saveDeploy.start({ ...save, ...{ actor: "invented" } }), {
    code: "BAD_REQUEST",
  });
  await assert.rejects(
    client.saveDeploy.start({ ...save, origin: { ...origin, ...{ installation: "other" } } }),
    { code: "BAD_REQUEST" }
  );
  await assert.rejects(guest.control.setupCatalog({}), { code: "UNAUTHORIZED" });
  const resources = join(f.config.repoRoot, ".civ7", "outputs", "resources");
  await mkdir(resources, { recursive: true });
  await writeFile(
    join(resources, "game-speeds.xml"),
    '<Row GameSpeedType="GAMESPEED_STANDARD" Name="Standard"/>'
  );
  const { catalog } = await client.control.setupCatalog({});
  assert.deepEqual(catalog.gameSpeeds, [{ value: "GAMESPEED_STANDARD", label: "Standard" }]);
  // Retired routes and the internal Play reader must both be absent from the public API.
  for (const [route, json] of [
    ["authoring/recipeDag", { recipeId: "mod-swooper-maps/standard" }],
    ["control/setupConfig", {}],
    ["reader/map/summary", { requestId }],
  ] as const) {
    const retired = await fetch(daemon.origin + "/rpc/" + route, {
      method: "POST",
      headers: { authorization: "Bearer " + f.config.token, "content-type": "application/json" },
      body: JSON.stringify({ json }),
      redirect: "error",
    });
    assert.equal(retired.status, 404);
    assert.match(retired.headers.get("content-type") ?? "", /^text\/plain\b/);
  }
  const attempt = {
    requestId: randomUUID(),
    origin,
    canonicalConfig,
    seed: 43,
    gameSeed: 47,
    worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6, resources: "balanced" },
    setupConfig: {
      gameOptions: {},
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: {} }],
    },
  };
  for (const action of [client.runInGame.start, client.runInGame.status, client.runInGame.cancel]) {
    await assert.rejects(action({ ...attempt, requestId: "outside:workspace" }), {
      code: "BAD_REQUEST",
    });
  }
  await assert.rejects(client.runInGame.start(attempt), (error: unknown) => {
    assert(error instanceof Error && "code" in error && "data" in error);
    assert.equal(error.code, "SERVICE_UNAVAILABLE");
    assert.deepEqual(error.data, {
      requestId: attempt.requestId,
      beforeWrite: true,
      safeFailureCategory: "dependency-unavailable",
      recoveryActions: [],
    });
    return true;
  });
  await assert.rejects(client.runInGame.status(attempt), { code: "NOT_FOUND" });
  await assert.rejects(client.runInGame.cancel(attempt), { code: "NOT_FOUND" });
  assert.deepEqual((await client.operations.current({})).runInGame, { active: null, recent: [] });
  const withdrawal = { ...attempt, condition: "only-if-unadmitted" as const };
  await assert.rejects(guest.runInGame.cancel(withdrawal), { code: "UNAUTHORIZED" });
  await assert.rejects(client.runInGame.start(withdrawal), { code: "BAD_REQUEST" });
  await assert.rejects(client.runInGame.status(withdrawal), { code: "BAD_REQUEST" });
  await assert.rejects(client.runInGame.status(attempt), { code: "NOT_FOUND" });
  // Drop the cancellation response. Only exact readback may settle the attempt.
  const lost = await fetch(daemon.origin + "/rpc/runInGame/cancel", {
    method: "POST",
    headers: { authorization: "Bearer " + f.config.token, "content-type": "application/json" },
    body: JSON.stringify({ json: withdrawal }),
    redirect: "error",
  });
  assert.equal(lost.status, 200);
  await lost.body?.cancel();
  const closed = await client.runInGame.status(attempt);
  assert(closed.status === "cancelled" && closed.settled);
  assert.equal(closed.setupWrites, "none");
  assert.equal(closed.host, "withheld");
  assert.deepEqual(await client.runInGame.cancel(withdrawal), closed);
  assert.deepEqual(await client.runInGame.start(attempt), closed);
  await assert.rejects(client.runInGame.cancel({ ...withdrawal, gameSeed: 48 }), {
    code: "NOT_FOUND",
  });
  assert.deepEqual((await readdir(f.catalog)).sort(), f.members);
  const abort = new AbortController();
  const events = await client.studio.eventsWatch({}, { signal: abort.signal });
  const first = await events.next();
  assert(!first.done && first.value.type === "hello");
  assert.equal(first.value.serverInstanceId, state.serverInstanceId);
  assert.equal(first.value.serverStartedAt, state.serverStartedAt);
  assert.equal(f.connections(), 0);
  const opening = await client.saveDeploy.start(save);
  assert.equal(opening.requestId, requestId);
  const event = await events.next();
  assert(!event.done && event.value.type === "operation");
  abort.abort();
  const cliIssuer = await f.verifyHeld(requestId);
  const expected = { canonicalConfig, intent: save.intent, origin, startingCopy };
  // Reopen while the original writer is held. A client can recover its own
  // frozen submissions, but a fresh connection must not admit anything.
  const reopened = f.connect(daemon.origin);
  const watch = new AbortController();
  try {
    const stream = await reopened.studio.eventsWatch({}, { signal: watch.signal });
    const hello = await stream.next();
    assert(!hello.done && hello.value.type === "hello");
    const current = await reopened.operations.current({});
    for (const observed of [hello.value, current, cliIssuer]) {
      assert.equal(observed.serverInstanceId, origin.serverInstanceId);
      assert.equal(observed.serverStartedAt, origin.serverStartedAt);
    }
    const active = await reopened.saveDeploy.status({ requestId, expected });
    assert.equal(active.status, "running");
    assert.equal(active.phase, "deploying");
    assert.deepEqual(current.saveDeploy.active, active);
    assert.deepEqual(await reopened.runInGame.status(attempt), closed);
    assert(!JSON.stringify([hello.value, current, active, closed]).includes(f.config.token));
  } finally {
    watch.abort();
  }

  // A second process identity can see the very same records. Matching recent
  // history alone would mistake it for the owner of this live Save.
  const separate = await startDaemon({ ...f.config, port: 0 });
  try {
    const reader = f.connect(separate.origin);
    const foreign = await reader.operations.current({});
    assert.notEqual(foreign.serverInstanceId, origin.serverInstanceId);
    assert.deepEqual(await reader.runInGame.status(attempt), closed);
    assert.equal(foreign.saveDeploy.active, null);
    const projected = await reader.saveDeploy.status({ requestId, expected });
    assert.equal(projected.status, "uncertain");
    assert.equal(projected.safeFailureCategory, "ownership");
    assert.deepEqual(foreign.saveDeploy.recent, [projected]);
  } finally {
    await separate.stop();
  }
  assert.equal((await client.saveDeploy.status({ requestId, expected })).status, "running");
  const unseen = { ...attempt, requestId: randomUUID() };
  await assert.rejects(client.runInGame.cancel({ ...unseen, condition: withdrawal.condition }), {
    code: "NOT_FOUND",
  });
  const busy = await client.saveDeploy.checkInstallation({
    configId: canonicalConfig.id,
    digest: startingCopy.digest,
  });
  assert.equal(busy.result, "unavailable");
  assert.equal(f.attempts(), 1);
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

  const alias = join(fixed.repoRoot, "mods-alias");
  await symlink(fixed.modsDirectory, alias, "dir");
  const next = await startDaemon({ ...fixed, modsDirectory: alias });
  try {
    const restored = f.connect(next.origin);
    const after = await restored.operations.current({});
    assert.notEqual(after.serverInstanceId, state.serverInstanceId);
    assert.deepEqual(await restored.runInGame.status(attempt), closed);
    assert.deepEqual(await restored.runInGame.start(attempt), closed);
    await assert.rejects(
      restored.runInGame.cancel({ ...unseen, condition: withdrawal.condition }),
      { code: "NOT_FOUND" }
    );
    await assert.rejects(restored.runInGame.status(unseen), { code: "NOT_FOUND" });
    const complete = await restored.saveDeploy.status({ requestId, expected });
    assert.equal(complete.status, "complete");
    const cli = await f.cli(["operations", "current"], 0);
    assert.equal(cli.result.serverInstanceId, after.serverInstanceId);
    assert.equal(cli.result.serverStartedAt, after.serverStartedAt);
    assert.deepEqual(cli.result.saveDeploy.recent, [complete]);
    assert.deepEqual(cli.result.runInGame.recent, [closed]);
    assert.deepEqual(await restored.authoring.mapConfigs({}), {
      configs: [
        ...standardMapConfigs.map((config) => serializeMapConfigEnvelope(config)),
        canonicalConfig,
      ].sort((a, b) => a.id.localeCompare(b.id, "en")),
      incomplete: false,
    });
    await assert.rejects(
      restored.saveDeploy.status({
        requestId,
        expected: { origin, canonicalConfig, intent: "create" },
      }),
      { code: "NOT_FOUND" }
    );
    assert.deepEqual(await restored.saveDeploy.start(save), complete);
    await assert.rejects(
      restored.saveDeploy.status({
        requestId,
        expected: {
          ...expected,
          origin: {
            serverInstanceId: after.serverInstanceId,
            serverStartedAt: after.serverStartedAt,
          },
        },
      }),
      { code: "NOT_FOUND" }
    );
    await f.verifyComplete(requestId);
  } finally {
    await next.stop();
  }

  const repoRoot = join(fixed.repoRoot, "different-source");
  await mkdir(repoRoot);
  const other = await startDaemon({ ...fixed, repoRoot });
  try {
    const changed = f.connect(other.origin);
    await assert.rejects(changed.runInGame.cancel(withdrawal), { code: "NOT_FOUND" });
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
  // A different installation can have a genuine local receipt with the same ID and draft.
  const modsDirectory = join(fixed.repoRoot, "other-mods");
  await mkdir(modsDirectory);
  const independent = await startDaemon({
    ...fixed,
    modsDirectory,
    coordinationRoot: join(fixed.repoRoot, "other-state"),
  });
  try {
    const local = f.connect(independent.origin);
    await assert.rejects(local.runInGame.cancel(withdrawal), { code: "NOT_FOUND" });
    assert.deepEqual((await local.operations.current({})).runInGame.recent, []);
    const { serverInstanceId, serverStartedAt } = await local.operations.current({});
    await assert.rejects(local.saveDeploy.start(save), { code: "CONFLICT" });
    assert.deepEqual(await readdir(modsDirectory), []);
    assert.equal(f.attempts(), 1);
    const localDraft = { ...expected, origin: { serverInstanceId, serverStartedAt } };
    await local.saveDeploy.start({ requestId, ...localDraft });
    const lookup = { requestId, expected: localDraft };
    assert.equal((await settledSave(local, lookup)).status, "complete");
    await assert.rejects(local.saveDeploy.status({ requestId, expected }), { code: "NOT_FOUND" });
    await assert.rejects(local.saveDeploy.start(save), { code: "CONFLICT" });
    assert.equal(f.attempts(), 2);
    await f.verifyInstalled(modsDirectory);
  } finally {
    await independent.stop();
  }
  assert.equal(f.connections(), 0);
  console.log(
    "Shared Save verified across restart and alias, one install per fixture, wrong issuer refused and zero Tuner connections."
  );
} finally {
  await f.close();
}

const stale = await sharedFixture();
try {
  const installed = join(stale.config.modsDirectory, SWOOPER_PHYSICS_MOD_ID);
  await mkdir(installed);
  await writeFile(join(installed, "previous"), "original");
  const previous = await stat(installed);
  const { serverInstanceId, serverStartedAt } = await stale.client.operations.current({});
  const expected = {
    canonicalConfig,
    intent: "current" as const,
    startingCopy: { digest: canonicalValueDigest(canonicalConfig), mustExist: false },
    origin: { serverInstanceId, serverStartedAt },
  };
  const id = randomUUID();
  await stale.client.saveDeploy.start({ requestId: id, ...expected });
  await stale.verifyHeld(id);

  // Change only a sibling label after the daemon captured the complete catalog.
  const sibling = join(stale.catalog, "sundered-archipelago.config.json");
  const original = await readFile(sibling, "utf8");
  const map = JSON.parse(original);
  const name = map.name.replace(/[a-z]/i, (c: string) => (c === "X" ? "Y" : "X"));
  assert.notEqual(name, map.name);
  const edited = original.replace(JSON.stringify(map.name), JSON.stringify(name));
  assert.deepEqual(JSON.parse(edited), { ...map, name });
  assert.equal(Buffer.byteLength(edited), Buffer.byteLength(original));
  await writeFile(sibling, edited);
  stale.release();

  const receipt = await settledSave(stale.client, { requestId: id, expected });
  assert.deepEqual(receipt, {
    requestId: id,
    status: "failed",
    phase: "failed",
    ok: false,
    safeFailureCategory: "deployment",
    saved: false,
    recoveryActions: ["inspect-deploy-output"],
  });
  const current = await stale.cli(["operations", "current"], 0);
  assert.deepEqual(current.result.saveDeploy, { active: null, recent: [receipt] });
  assert.deepEqual((await readdir(stale.catalog)).sort(), stale.members);
  assert.equal(await readFile(sibling, "utf8"), edited);
  assert.equal((await stat(installed)).ino, previous.ino);
  assert.deepEqual(await readdir(installed), ["previous"]);
  assert.equal(await readFile(join(installed, "previous"), "utf8"), "original");
  assert.equal(stale.attempts(), 1);
  assert.equal(stale.connections(), 0);
  console.log(
    "Stale catalog refused: sibling edit and prior install preserved, new source removed."
  );
} finally {
  await stale.close();
}
