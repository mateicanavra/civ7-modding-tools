import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalClient } from "@civ7/local-api/client";
import { startDaemon } from "../../server.js";
import { createOperationRecords } from "../../src/runtime/adapters/operation-records.js";
import { createTargetOwnership } from "../../src/runtime/adapters/target-ownership.js";
import { controllerPeer } from "./controller-peer.js";

type Peer = Awaited<ReturnType<typeof controllerPeer>>;
type Start = { requestId: string; turns: number };

function fixture(root: string, token: string, tunerPort: number) {
  return {
    repoRoot: root,
    coordinationRoot: join(root, "state"),
    modsDirectory: join(root, "Mods"),
    port: 0,
    token,
    tunerPort,
  };
}

if (import.meta.main) {
  const token = process.env.TEST_TOKEN;
  const port = Number(process.env.TEST_TUNER_PORT);
  assert(process.send && token && port > 0 && process.cwd() === process.env.HOME);
  const daemon = await startDaemon(fixture(process.cwd(), token, port));
  process.send(daemon.origin);
}

function connect(origin: string, token: string) {
  return createLocalClient({
    url: origin + "/rpc",
    headers: { authorization: "Bearer " + token },
  }).autoplay;
}

// Both callers reach the same discovery with the writer claimed but no Start admitted.
export async function qualifyStartDiscovery(root: string) {
  await mkdir(join(root, "Mods"), { recursive: true });
  const peer = await controllerPeer();
  const config = fixture(root, randomUUID(), peer.port);
  const records = createOperationRecords(join(config.coordinationRoot, "operations"));
  const probe = createTargetOwnership(config.coordinationRoot, undefined, () => {
    throw new Error("Autoplay cannot require an installation.");
  });
  async function assertWriterAvailable(available: boolean) {
    const lease = await probe.tryAcquire(
      { game: `127.0.0.1:${peer.port}` },
      { kind: "autoplay", requestId: randomUUID() }
    );
    if (lease.acquired) await lease.release();
    assert.equal(lease.acquired, available);
  }

  try {
    for (const cut of ["shutdown", "disconnect"] as const) {
      const daemon = await startDaemon(config);
      const client = connect(daemon.origin, config.token);
      const discovery = peer.holdNextDiscovery();
      const requestId = randomUUID();
      const input = { requestId, turns: 1 };
      const key = { kind: "autoplay", requestId } as const;
      const caller = new AbortController();
      const signal = AbortSignal.any([caller.signal, AbortSignal.timeout(10000)]);
      const response = client.start(input, { signal });
      try {
        await Promise.race([
          discovery.held,
          response.then(() => {
            throw new Error("Start settled before discovery.");
          }),
        ]);
        await assertWriterAvailable(false);
        assert.equal(await records.read(key), null);
        assert.deepEqual(await records.list(), []);
        assert.deepEqual(peer.operations, []);
        assert.deepEqual(peer.calls, []);
        signal.throwIfAborted();

        if (cut === "shutdown") {
          // Stop closes admission synchronously. Let the valid discovery reply race drain.
          const stopping = daemon.stop();
          discovery.release();
          // Shutdown may close HTTP before it delivers the refusal.
          const [[reply]] = await Promise.all([Promise.allSettled([response]), stopping]);
          if (reply.status === "fulfilled") {
            assert.equal(reply.value.requestId, requestId);
            assert.equal(reply.value.status, "refused");
            assert.equal(reply.value.dispatch, "not-dispatched");
          }
          await peer.assertReleased();
          assert.equal(peer.connections(), 1);
          assert.deepEqual(peer.operations, []);
          assert.deepEqual(peer.calls, []);
          assert.equal(await records.read(key), null);
          assert.deepEqual(await records.list(), []);
          await assertWriterAvailable(true);
          continue;
        }

        // A new daemon can own the same target. Losing just its HTTP caller leaves that
        // ownership intact. Wait for a settled receipt without issuing another Start.
        caller.abort();
        await assert.rejects(response);
        await assertWriterAvailable(false);
        assert.deepEqual(await records.list(), []);
        discovery.release();
        const deadline = AbortSignal.timeout(5000);
        const lookup = () => client.startReceipt({ requestId }, { signal: deadline });
        let { receipt } = await lookup();
        while (!receipt || receipt.status === "uncertain") {
          deadline.throwIfAborted();
          await Bun.sleep(10);
          receipt = (await lookup()).receipt;
        }
        assert.equal(receipt.requestId, requestId);
        assert.equal(receipt.status, "confirmed");
        assert.equal(receipt.reason, "activated");
        assert.equal(receipt.dispatch, "sent");
        const count = peer.operations.length;
        assert.deepEqual(await client.start(input), receipt);
        assert.equal(peer.operations.length, count);
      } finally {
        discovery.release();
        await daemon.stop();
      }
    }
    await peer.assertReleased();
    await assertWriterAvailable(true);
    assert.equal(peer.connections(), 2);
    assert.equal(peer.operations.filter((op) => op === "game.autoplayStart").length, 1);
    assert.deepEqual(
      peer.calls.filter(([field]) => field === "active"),
      [["active", true]]
    );
  } finally {
    peer.close();
  }
}

// The old document activated autoplay. The new document has no reply for its ticket.
export async function qualifyReplacedStart(root: string) {
  await mkdir(join(root, "Mods"), { recursive: true });
  const peer = await controllerPeer();
  const config = fixture(root, randomUUID(), peer.port);
  const input = { requestId: randomUUID(), turns: 1 };
  try {
    let replaced = false;
    peer.beforeNextStartCollection(async () => {
      assert.deepEqual(peer.calls.at(-1), ["active", true]);
      await peer.replaceDocument();
      replaced = true;
    });
    const first = await startDaemon(config);
    const result = await connect(first.origin, config.token).start(input).finally(first.stop);
    await peer.assertReleased();
    assert(replaced);
    assert.equal(peer.connections(), 1);
    assert.equal(result.requestId, input.requestId);
    assert.equal(result.status, "uncertain");
    assert.equal(result.reason, "dispatch-unknown");
    assert.equal(result.dispatch, "indeterminate");
    assert.equal(result.noRepeat, true);
    assert.equal(result.next, "reconcile");
    assert.equal(peer.operations.filter((op) => op === "game.autoplayStart").length, 1);
    assert.equal(peer.calls.filter(([field]) => field === "active").length, 1);

    const records = createOperationRecords(join(config.coordinationRoot, "operations"));
    const saved = await records.list();
    assert.equal(saved.length, 1);
    const original = peer.ticketBoots[peer.operations.indexOf("game.autoplayStart")];
    const [row] = saved;
    assert(original && row);
    assert.deepEqual(row.key, { kind: "autoplay", requestId: input.requestId });
    assert.equal(JSON.parse(row.content).start.boot, original);
    const writes = peer.calls.length;
    const connections = peer.connections();
    const restored = await startDaemon(config);
    try {
      const client = connect(restored.origin, config.token);
      const lookup = await client.startReceipt({ requestId: input.requestId });
      assert.deepEqual(lookup.receipt, result);
      assert.deepEqual(lookup.decisionAfter, {
        requestId: input.requestId,
        revision: row.revision,
      });
      assert.deepEqual(await client.start(input), result);
      assert.equal(peer.connections(), connections);

      // A's controlling player cannot fill in for an unassigned observer on B.
      peer.clearObserver();
      const offset = peer.operations.length;
      const missing = await client.status({ requestId: randomUUID() });
      assert.equal(missing.status, "refused");
      assert.equal(missing.reason, "unavailable");
      assert.equal(missing.dispatch, "not-dispatched");
      assert.deepEqual(peer.operations.slice(offset), ["instance.ping", "game.autoplayObserve"]);
      const replacement = peer.ticketBoots.at(-1);
      assert(replacement && replacement !== original);

      // Only the new observation can establish current state. It cannot settle A.
      peer.completeTurn();
      const afterTurn = peer.operations.length;
      const requestId = randomUUID();
      const status = await client.status({ requestId });
      assert.equal(status.requestId, requestId);
      assert.equal(status.status, "confirmed");
      assert.equal(status.reason, "inactive");
      assert.equal(status.dispatch, "not-dispatched");
      assert.equal(status.before?.turn, 42);
      assert.equal(status.before?.playerId, 0);
      assert.equal(status.before?.isActive, false);
      assert.deepEqual(peer.operations.slice(afterTurn), [
        "instance.ping",
        "game.autoplayObserve",
        "game.autoplayObserve",
      ]);
      assert.deepEqual(new Set(peer.ticketBoots.slice(offset)), new Set([replacement]));

      const count = peer.operations.length;
      assert.deepEqual(await client.startReceipt({ requestId: input.requestId }), lookup);
      const blind = await client.start({ requestId: randomUUID(), turns: 1 });
      assert.equal(blind.status, "guarded");
      assert.equal(blind.reason, "prior-start-review-required");
      assert.equal(blind.dispatch, "not-dispatched");
      assert.equal(blind.noRepeat, true);
      assert.deepEqual(blind.priorStart, result);
      assert.deepEqual(blind.decisionAfter, lookup.decisionAfter);
      assert.deepEqual(await records.list(), saved);
      assert.equal(peer.operations.length, count);
      assert.equal(peer.calls.length, writes);
      assert.equal(peer.connections(), connections + 1);
    } finally {
      await restored.stop();
    }
    await peer.assertReleased();
  } finally {
    peer.close();
  }
}

// The parent owns both the simulated game and the reply barrier. Only the writer dies.
async function interrupt(config: ReturnType<typeof fixture>, peer: Peer, a: Start) {
  const listening = Promise.withResolvers<string>();
  const accepted = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const child = Bun.spawn({
    cmd: [process.execPath, "--no-env-file", fileURLToPath(import.meta.url)],
    cwd: config.repoRoot,
    env: {
      HOME: config.repoRoot,
      TEST_TOKEN: config.token,
      TEST_TUNER_PORT: String(config.tunerPort),
    },
    timeout: 20000,
    killSignal: "SIGKILL",
    ipc(origin: string) {
      listening.resolve(origin);
    },
    onExit() {
      listening.reject(new Error("Fixture daemon exited before listening"));
    },
  });
  try {
    const origin = await listening.promise;
    const client = connect(origin, config.token);
    peer.beforeNextStartReply(async () => {
      accepted.resolve();
      await release.promise;
      // The parent releases this barrier only after the writer has exited.
      return "withhold" as const;
    });
    const response = assert.rejects(client.start(a, { signal: AbortSignal.timeout(10000) }));
    await Promise.race([
      accepted.promise,
      response.then(() => {
        throw new Error("Start failed before Controller acceptance");
      }),
    ]);
    assert.deepEqual(peer.calls.at(-1), ["active", true]);
    child.kill("SIGKILL");
    await child.exited;
    assert.equal(child.signalCode, "SIGKILL");
    await response;
  } finally {
    if (!child.killed) child.kill("SIGKILL");
    await child.exited;
    release.resolve();
  }
  await peer.assertReleased();
  assert.deepEqual(peer.heldStartWrites, []);
}

async function rejectInvalidRequests(
  origin: string,
  token: string,
  a: Start,
  decision: { requestId: string; revision: string }
) {
  const client = connect(origin, token);
  const guest = connect(origin, randomUUID());
  await assert.rejects(guest.startReceipt({ requestId: a.requestId }), { code: "UNAUTHORIZED" });
  await assert.rejects(guest.start(a), { code: "UNAUTHORIZED" });
  await assert.rejects(
    client.startReceipt({ requestId: a.requestId, ...{ actor: "local-operator" } }),
    { code: "BAD_REQUEST" }
  );

  const candidate = { requestId: randomUUID(), turns: 1, newDecisionAfter: decision };
  const target = { realm: "game" as const, boot: "boot", epoch: 1 };
  const serverInstanceId = randomUUID();
  for (const invalid of [
    { actor: "local-operator" },
    { playOnly: true },
    { turns: 51 },
    { newDecisionAfter: { ...decision, revision: "" } },
    { newDecisionAfter: { ...decision, actor: "local-operator" } },
    { expectedTarget: { serverInstanceId, target: { ...target, epoch: -1 } } },
    { expectedTarget: { serverInstanceId, target: { ...target, permissions: ["autoplay"] } } },
  ]) {
    await assert.rejects(client.start({ ...candidate, ...invalid }), { code: "BAD_REQUEST" });
  }
  await assert.rejects(
    client.configure({ requestId: randomUUID(), turns: 1, ...{ playOnly: true } }),
    { code: "BAD_REQUEST" }
  );
  await assert.rejects(client.stop({ requestId: randomUUID(), ...{ turns: 1 } }), {
    code: "BAD_REQUEST",
  });
  const internal = await fetch(origin + "/rpc/autoplay/checkSettings", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ json: { action: "start", settings: a } }),
    redirect: "error",
    signal: AbortSignal.timeout(3000),
  });
  assert.equal(internal.status, 404);
  await internal.body?.cancel();
}

async function rejectUnreadableHistory(
  client: ReturnType<typeof connect>,
  directory: string,
  a: Start
) {
  // An unexpected entry makes the real adapter refuse the store without changing A's bytes.
  const unexpected = join(directory, randomUUID());
  function unavailable(error: unknown) {
    assert(error instanceof Error && "defined" in error && "code" in error && "data" in error);
    assert.equal(error.defined, true);
    assert.equal(error.code, "INTERNAL_SERVER_ERROR");
    assert.equal(error.message, "Operation records are unavailable.");
    assert.equal(error.data, undefined);
    const cause = error.cause;
    assert(cause instanceof Error && "response" in cause);
    const { response } = cause;
    assert(response && typeof response === "object" && "status" in response);
    assert.equal(response.status, 500);
    return true;
  }
  await mkdir(unexpected);
  try {
    await assert.rejects(client.startReceipt({ requestId: a.requestId }), unavailable);
    await assert.rejects(client.start(a), unavailable);
    await assert.rejects(client.configure({ requestId: randomUUID(), turns: 1 }), unavailable);
    await assert.rejects(client.stop({ requestId: randomUUID() }), unavailable);
  } finally {
    await rmdir(unexpected);
  }
}

export async function qualifyInterruptedStart(root: string) {
  await mkdir(join(root, "Mods"), { recursive: true });
  const peer = await controllerPeer();
  const config = fixture(root, randomUUID(), peer.port);
  const restart = { ...config, modsDirectory: join(root, "missing-Mods") };
  const directory = join(config.coordinationRoot, "operations");
  const records = createOperationRecords(directory);
  const a = { requestId: randomUUID(), turns: 1 };
  const starts = () => peer.operations.filter((op) => op === "game.autoplayStart").length;
  try {
    await interrupt(config, peer, a);
    // A timeout settled as uncertain would give the same public answer. Verify the cut on disk.
    const row = await records.read({ kind: "autoplay", requestId: a.requestId });
    assert(row);
    const { receipt } = JSON.parse(row.content);
    assert.equal(receipt.action, "start");
    assert.equal(receipt.requestId, a.requestId);
    assert.equal(receipt.status, "running");
    assert(!("outcome" in receipt));
    assert.equal(starts(), 1);
    peer.completeTurn();

    const sockets = peer.connections();
    const daemon = await startDaemon(restart);
    const client = connect(daemon.origin, config.token);
    const b = { requestId: randomUUID(), turns: 1 };
    try {
      await rejectUnreadableHistory(client, directory, a);
      assert.equal(peer.connections(), sockets);
      const review = await client.startReceipt({ requestId: a.requestId });
      assert(review.receipt && review.decisionAfter);
      assert.equal(review.receipt.requestId, a.requestId);
      assert.equal(review.receipt.status, "uncertain");
      assert.equal(review.receipt.dispatch, "indeterminate");
      assert.equal(review.receipt.noRepeat, true);
      assert.equal(review.receipt.next, "reconcile");
      assert.equal(review.receipt.attempted, undefined);
      assert.equal(review.receipt.applied, undefined);
      assert.deepEqual(review.decisionAfter, { requestId: a.requestId, revision: row.revision });
      await rejectInvalidRequests(daemon.origin, config.token, a, review.decisionAfter);
      assert.deepEqual(await client.start(a), review.receipt);
      const mismatch = await client.start({ ...a, turns: 2 });
      assert.equal(mismatch.reason, "request-conflict");
      assert.equal(mismatch.dispatch, "not-dispatched");
      assert.deepEqual(await client.startReceipt({}), review);
      assert.deepEqual(await records.list(), [row]);
      assert.equal(peer.connections(), sockets);

      const reviewed = { ...b, newDecisionAfter: review.decisionAfter };
      const stale = await client.start({
        ...reviewed,
        expectedTarget: {
          serverInstanceId: randomUUID(),
          target: { realm: "game", boot: "previous", epoch: 1 },
        },
      });
      assert.equal(stale.reason, "target-changed");
      assert.equal(stale.dispatch, "not-dispatched");
      assert.deepEqual(await client.startReceipt({}), review);

      // B has spent A's review but has not settled. A is still readable without a second claim.
      let checkedBusy = false;
      peer.beforeNextStartReply(async () => {
        const count = peer.operations.length;
        const options = { signal: AbortSignal.timeout(3000) };
        assert.deepEqual(await client.start(a, options), review.receipt);
        assert.deepEqual(await client.startReceipt({ requestId: a.requestId }, options), {
          receipt: review.receipt,
          decisionAfter: null,
        });
        assert.equal(peer.operations.length, count);
        checkedBusy = true;
      });
      peer.throwAfterNextActivation();
      const result = await client.start(reviewed);
      assert(checkedBusy);
      assert.deepEqual(peer.heldStartWrites, [b.requestId]);
      assert.equal(result.status, "uncertain");
      assert.equal(result.requestId, b.requestId);
      assert.equal(result.dispatch, "indeterminate");
      assert.equal(result.noRepeat, true);
      assert.deepEqual(result.attempted, { field: "active", value: true });
      assert.deepEqual(result.applied, [
        { field: "turns", value: 1 },
        { field: "observeAsPlayer", value: 0 },
        { field: "returnAsPlayer", value: 0 },
        { field: "pause", value: false },
      ]);
      assert.equal(result.preActivation?.isActive, false);
      assert.equal(result.preActivation?.turns, 1);
      assert.equal(result.after, undefined);
      assert.equal(starts(), 2);
      await daemon.stop();
      await peer.assertReleased();

      const beforeLookup = peer.connections();
      const restored = await startDaemon(restart);
      try {
        const next = connect(restored.origin, config.token);
        const latest = await next.startReceipt({ requestId: b.requestId });
        assert.deepEqual(latest.receipt, result);
        assert.equal(latest.decisionAfter?.requestId, b.requestId);
        assert.deepEqual(await next.start(reviewed), result);
        assert.equal(peer.connections(), beforeLookup);
        const guarded = await next.start({ ...reviewed, requestId: randomUUID() });
        assert.equal(guarded.status, "guarded");
        assert.equal(guarded.dispatch, "not-dispatched");
        assert.equal(guarded.reason, "prior-start-review-required");
        assert.deepEqual(guarded.priorStart, result);
        assert.deepEqual(guarded.decisionAfter, latest.decisionAfter);
        assert.equal(starts(), 2);
        assert.equal(peer.calls.filter(([field]) => field === "active").length, 2);
        assert(!existsSync(restart.modsDirectory));
      } finally {
        await restored.stop();
      }
    } finally {
      await daemon.stop();
    }
    await peer.assertReleased();
  } finally {
    peer.close();
  }
}
