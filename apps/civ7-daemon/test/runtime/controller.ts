import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSharedController } from "@civ7/controller-link";
import { createLocalClient } from "@civ7/local-api/client";
import { serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { Effect } from "effect";
import { startDaemon } from "../../server.js";
import { qualifyBegin } from "./begin.js";
import { controllerPeer } from "./controller-peer.js";
import { qualifyExit } from "./exit.js";
import { qualifyHostTake } from "./host-take.js";
import { qualifyInstalledStart } from "./installed-start.js";
import { qualifyReplacedStart, qualifyStartDiscovery } from "./interrupted-start.js";
import { qualifyLostStart } from "./lost-start.js";
import { qualifyMapProducts } from "./map-products.js";
import { qualifyReportedSeeds } from "./reported-seeds.js";
import { qualifyRestart } from "./restart.js";
import { qualifyReturnToMenu } from "./return-to-menu.js";
import { qualifyShellDiscovery } from "./shell-discovery.js";
import { shellPeer } from "./shell-peer.js";
import { verifyStatusTrace } from "./status-trace.js";
import { qualifyStudioEntry } from "./studio-entry.js";

async function qualifyLostSetup() {
  const peer = await shellPeer();
  const controller = createSharedController({
    execute({ command, expectedConnectionEpoch }) {
      if (expectedConnectionEpoch !== undefined && expectedConnectionEpoch !== 1)
        return Effect.fail({ dispatchStatus: "not-dispatched" });
      return Effect.promise(async () => {
        const output = await peer.command(command);
        return {
          connectionEpoch: 1,
          state: { name: "App UI", id: "shell" },
          output: output === null ? [] : [output],
        };
      });
    },
  });
  async function inspect(input: Parameters<typeof controller.shell.setupInspect>[0]) {
    const receipt = await Effect.runPromise(controller.shell.setupInspect(input));
    return receipt.status === "matched" && receipt.value.kind === "observed"
      ? receipt.value.evidence
      : undefined;
  }
  const discovery = await Effect.runPromise(
    controller.instance.ping({ realm: "shell", requestId: randomUUID() })
  );
  assert(discovery.status === "matched" && discovery.value.kind === "shell");
  const call: Parameters<typeof inspect>[0] = {
    target: discovery.target,
    requestId: randomUUID(),
    setup: {
      mapScript: "{civ7-controller}/maps/studio-run.js",
      mapSize: "MAPSIZE_STANDARD",
      mapSeed: -456,
      gameSeed: 789,
      playerCount: 6,
      gameOptions: {},
      mapOptions: {},
      playerOptions: [],
    },
  };
  const expected = await inspect(call);
  assert(expected?.step === "settings");
  peer.loseNextSetupReply();
  const result = await Effect.runPromise(controller.shell.setupApply({ ...call, expected }));
  assert.equal(result.status, "indeterminate");

  // Simulate the next frame. Reading the settled settings must not claim a slot or start a game.
  peer.advanceSetupRevision();
  const later = await inspect({ ...call, requestId: randomUUID() });
  assert(later?.step === "human" && later.revision > expected.revision);
  assert.equal(later.mapSeed, call.setup.mapSeed);
  assert.equal(later.gameSeed, call.setup.gameSeed);
  assert.deepEqual(peer.counts(), { setupCalls: 4, hostCalls: 0 });
}

async function qualify(root: string, peer: Awaited<ReturnType<typeof controllerPeer>>) {
  const config = {
    repoRoot: root,
    modsDirectory: join(root, "Mods"),
    coordinationRoot: join(root, "state"),
    port: 0,
    token: randomUUID(),
    tunerPort: peer.port,
  };
  function connect(origin: string) {
    return createLocalClient({
      url: origin + "/rpc",
      headers: { authorization: "Bearer " + config.token },
    });
  }

  await mkdir(config.modsDirectory);
  const daemon = await startDaemon(config);
  const client = connect(daemon.origin);
  const start = { requestId: randomUUID(), turns: 3, observeAsPlayer: 2 };
  const stop = { requestId: randomUUID() };
  let boundStop: Parameters<typeof client.autoplay.stop>[0];
  let lost: Awaited<ReturnType<typeof client.autoplay.stop>>;
  try {
    const guest = createLocalClient({ url: daemon.origin + "/rpc" });
    await assert.rejects(guest.autoplay.start(start), { code: "UNAUTHORIZED" });
    await assert.rejects(guest.autoplay.startReceipt({}), { code: "UNAUTHORIZED" });
    await assert.rejects(guest.studio.liveWatch({}), { code: "UNAUTHORIZED" });
    assert.equal(peer.connections(), 0);

    // The same App UI state number, player and turn on a new boot are not the same target.
    peer.rebootBeforeStart();
    const stale = await client.autoplay.start({ ...start, requestId: randomUUID() });
    assert.equal(stale.status, "refused");
    assert.equal(stale.reason, "not-sent");
    assert.equal(stale.dispatch, "not-dispatched");
    assert.equal(peer.operations.at(-1), "game.autoplayStart");
    assert.deepEqual(peer.calls, []);

    let blocked = false;
    const { serverInstanceId, serverStartedAt } = await client.operations.current({});
    const canonicalConfig = serializeMapConfigEnvelope({
      ...standardMapConfigs[0],
      id: "studio-current",
    });
    const save = {
      origin: { serverInstanceId, serverStartedAt },
      requestId: randomUUID(),
      intent: "current" as const,
      canonicalConfig,
      startingCopy: { digest: canonicalValueDigest(canonicalConfig), mustExist: false },
    };
    peer.beforeNextStartReply(async () => {
      assert.deepEqual(peer.calls.at(-1), ["active", true]);
      await assert.rejects(client.saveDeploy.start(save), { code: "CONFLICT" });
      await assert.rejects(client.saveDeploy.status({ requestId: save.requestId }), {
        code: "NOT_FOUND",
      });
      blocked = true;
    });
    const started = await client.autoplay.start(start);
    assert(blocked);
    const mutations = () => peer.operations.filter((op) => op === "game.autoplayStart").length;
    const count = mutations();
    const replay = await client.autoplay.start(start);
    assert.deepEqual(replay, started);
    const fresh = await client.autoplay.start({ ...start, requestId: randomUUID() });
    assert.equal(fresh.reason, "prior-start-review-required");
    assert.deepEqual(fresh.priorStart, started);
    assert.equal(mutations(), count);
    assert.deepEqual(peer.heldStartWrites, [start.requestId]);
    assert.equal(peer.calls.length, 5);

    assert.equal(started.requestId, start.requestId);
    assert.equal(started.status, "confirmed");
    assert.equal(started.dispatch, "sent");
    assert.equal(started.preActivation?.turns, 3);
    assert.equal(started.preActivation?.isActive, false);
    assert.equal(started.after?.isActive, true);
    assert.equal(started.after?.observeAsPlayer, 2);
    assert.deepEqual(peer.calls, [
      ["turns", 3],
      ["observe", 2],
      ["return", 0],
      ["pause", false],
      ["active", true],
    ]);
    assert.equal(peer.connections(), 1);

    const active = await client.autoplay.status({ requestId: randomUUID() });
    assert.equal(active.reason, "active");
    assert.equal(active.before?.playerId, 2);
    assert.equal(active.before?.returnAsPlayer, 0);
    const override = await client.autoplay.stop({ requestId: randomUUID(), returnAsPlayer: 2 });
    assert.equal(override.reason, "wrong-return-player");
    assert.equal(override.dispatch, "not-dispatched");
    assert.equal(peer.calls.length, 5);
    peer.clearObserver();
    const unassigned = await client.autoplay.status({ requestId: randomUUID() });
    assert.equal(unassigned.reason, "active");
    assert.equal(unassigned.before?.playerId, -1);
    const watching = new AbortController();
    const stream = await client.studio.liveWatch({}, { signal: watching.signal });
    const live = await stream.next();
    assert(!live.done && live.value.state.status === "ok");
    assert.equal(live.value.state.autoplayActive, true);
    const expectedTarget = live.value.state.observedTarget;
    assert(expectedTarget);
    watching.abort();

    boundStop = { ...stop, expectedTarget };
    // A separate installer can own Mods while the operator stops an active game.
    const installer = tryAcquireInstallation(config.modsDirectory);
    assert(installer);
    try {
      peer.dropStopReply();
      lost = await client.autoplay.stop(boundStop);
      assert.equal(lost.requestId, stop.requestId);
      assert.equal(lost.status, "uncertain");
      assert.equal(lost.reason, "dispatch-unknown");
      assert.equal(lost.dispatch, "indeterminate");
      assert.equal(lost.noRepeat, true);
      assert.equal(lost.next, "reconcile");
      assert.equal(lost.applied, undefined);
      assert.equal(lost.attempted, undefined);
      assert.deepEqual(peer.calls.slice(5), [
        ["return", 0],
        ["active", false],
      ]);
      const beforeDuplicate = peer.operations.length;
      assert.deepEqual(await client.autoplay.stop(boundStop), lost);
      assert.equal(peer.operations.length, beforeDuplicate);
      assert.equal(tryAcquireInstallation(config.modsDirectory), undefined);
    } finally {
      installer.release();
    }
    const status = await client.autoplay.status({ requestId: randomUUID() });
    assert.equal(status.status, "confirmed");
    assert.equal(status.reason, "inactive");
    assert.equal(peer.connections(), 2);
  } finally {
    await daemon.stop();
  }
  await peer.assertReleased();

  peer.setGameActive(false);
  const beforeRestart = peer.operations.length;
  const writesBeforeRestart = peer.calls.length;
  const missingMods = join(root, "missing-Mods");
  const restarted = await startDaemon({ ...config, modsDirectory: missingMods });
  const next = connect(restarted.origin);
  try {
    assert.deepEqual(await next.autoplay.stop(boundStop), lost);
    await assert.rejects(lstat(missingMods), { code: "ENOENT" });
    assert.equal(peer.operations.length, beforeRestart);
    assert.equal(peer.calls.length, writesBeforeRestart);
    assert.equal(peer.connections(), 2);
    assert.equal(peer.operations.filter((op) => op === "game.autoplayStop").length, 1);

    peer.setGameActive(true);
    const abort = new AbortController();
    const first = await next.studio.liveWatch({}, { signal: abort.signal });
    const sample = await first.next();
    assert(!sample.done && sample.value.state.status === "ok");
    assert.equal(sample.value.state.turn, 41);
    assert.equal(sample.value.state.autoplayActive, false);
    // A second client joins the next observation, not a second polling loop.
    const before = peer.operations.length;
    const active = await next.studio.liveWatch({}, { signal: AbortSignal.timeout(30000) });
    const [left, right] = await Promise.all([first.next(), active.next()]);
    assert(!left.done && !right.done && left.value.state.status === "ok");
    assert.deepEqual(right.value, left.value);
    assert.notEqual(left.value.observedAt, sample.value.observedAt);
    abort.abort();
    const survivor = await active.next();
    assert(!survivor.done && survivor.value.state.status === "ok");
    assert.notEqual(survivor.value.observedAt, left.value.observedAt);
    assert.deepEqual(peer.operations.slice(before), [
      "instance.ping",
      "game.autoplayObserve",
      "instance.ping",
      "game.autoplayObserve",
    ]);
    const expectedTarget = survivor.value.state.observedTarget;
    assert(expectedTarget && expectedTarget.target.realm === "game");
    assert.equal(survivor.value.state.turn, 41);
    assert.equal(survivor.value.state.failureCount, 0);
    const review = await next.autoplay.startReceipt({});
    assert(review.decisionAfter);
    const connections = peer.connections();
    const previousWrites = peer.calls.length;
    async function expectUnavailable(failureCount: number) {
      const offset = peer.operations.length;
      const event = await active.next();
      assert(!event.done);
      const { state } = event.value;
      assert.equal(state.status, "error");
      assert.equal(state.failureCount, failureCount);
      assert.equal(state.observedTarget, undefined);
      assert.equal(state.autoplayActive, undefined);
      assert.equal(state.autoplayPaused, undefined);
      assert.deepEqual(peer.operations.slice(offset), ["instance.ping"]);
    }
    peer.setGameActive(false);
    await expectUnavailable(1);
    peer.setGameActive(true);
    peer.malformNextPingReply();
    await expectUnavailable(2);

    // Only the document changes. The same turn and socket cannot authorize the old target.
    const beforeReplacement = peer.operations.length;
    await peer.replaceDocument();
    const recovered = await active.next();
    assert(!recovered.done && recovered.value.state.status === "ok");
    const current = recovered.value.state.observedTarget;
    assert(current);
    assert.notEqual(current.target.boot, expectedTarget.target.boot);
    assert.equal(current.target.realm, expectedTarget.target.realm);
    assert.equal(current.target.epoch, expectedTarget.target.epoch);
    assert.equal(current.serverInstanceId, expectedTarget.serverInstanceId);
    assert.equal(recovered.value.state.turn, 41);
    assert.equal(recovered.value.state.autoplayActive, false);
    assert.equal(recovered.value.state.failureCount, 0);
    assert.deepEqual(peer.operations.slice(beforeReplacement), [
      "instance.ping",
      "game.autoplayObserve",
    ]);
    assert.equal(peer.connections(), connections);
    assert.equal(peer.calls.length, previousWrites);

    const replaced = await next.autoplay.start({
      ...start,
      requestId: randomUUID(),
      newDecisionAfter: review.decisionAfter,
      expectedTarget,
    });
    assert.equal(replaced.reason, "target-changed");
    assert.equal(replaced.dispatch, "not-dispatched");
    assert(!peer.operations.slice(beforeReplacement).includes("game.autoplayStart"));
    assert.equal(peer.calls.length, previousWrites);
    assert.deepEqual(await next.autoplay.startReceipt({}), review);
    await restarted.stop();
    assert.equal((await active.next()).done, true);
  } finally {
    await restarted.stop();
  }
  await peer.assertReleased();
}

const root = await mkdtemp(join(tmpdir(), "civ7-daemon-controller-"));
try {
  await qualifyLostSetup();
  await qualifyShellDiscovery();
  await qualifyHostTake();
  await qualifyStudioEntry();
  await qualifyMapProducts();
  await qualifyReportedSeeds();
  await qualifyRestart();
  await qualifyBegin();
  await qualifyReturnToMenu();
  await qualifyExit();
  await qualifyInstalledStart();
  await verifyStatusTrace(await realpath(root));
  await qualifyLostStart(join(await realpath(root), "lost-start"));
  await qualifyStartDiscovery(join(await realpath(root), "start-discovery"));
  await qualifyReplacedStart(join(await realpath(root), "replaced-start"));
  const peer = await controllerPeer();
  try {
    await qualify(await realpath(root), peer);
  } finally {
    peer.close();
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
console.log(
  "Managed Controller verified: authentication, boot replacement, CLI reissue after a lost HTTP reply, Save exclusion during autoplay, lost acknowledgement, no replay after restart, shared observation, cancellation and socket release."
);
