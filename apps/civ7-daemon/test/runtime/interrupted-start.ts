import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalClient } from "@civ7/local-api/client";
import { startDaemon } from "../../server.js";
import { createOperationRecords } from "../../src/runtime/adapters/operation-records.js";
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

    const connections = peer.connections();
    const restored = await startDaemon(config);
    try {
      const client = connect(restored.origin, config.token);
      const lookup = await client.startReceipt({ requestId: input.requestId });
      assert.deepEqual(lookup.receipt, result);
      assert.deepEqual(await client.start(input), result);
      assert.equal(peer.connections(), connections);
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
