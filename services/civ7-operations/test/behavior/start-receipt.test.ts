import { expect, test } from "bun:test";
import type { Controller } from "@civ7/play/client";
import { Effect } from "effect";
import { barrier, fixture } from "../support/service/fixture.js";

test("an admitted refusal consumes the review without clearing the uncertain start", async () => {
  const { host, boot, client, calls, disk } = fixture();
  const a = { requestId: "a", turns: 1 };
  const previous = await client.autoplay.start(a);
  expect(previous.status).toBe("uncertain");
  const peer = boot({
    ...host,
    identity: { serverInstanceId: "second", serverStartedAt: "later" },
    target: { ...host.target, source: "changed", installation: "other" },
  })();
  const guard = await peer.autoplay.start({ requestId: "retry", turns: 2 });
  expect(guard).toMatchObject({
    requestId: "retry",
    status: "guarded",
    dispatch: "not-dispatched",
    reason: "prior-start-review-required",
    priorStart: previous,
    noRepeat: true,
  });
  const review = guard.decisionAfter;
  if (!review) throw new Error("Missing original review");
  expect(await peer.autoplay.startReceipt({})).toEqual({
    receipt: previous,
    decisionAfter: review,
  });
  expect(disk.size).toBe(1);
  const b = { requestId: "b", turns: 2, returnAsPlayer: 1, newDecisionAfter: review };
  const refusal = await peer.autoplay.start(b);
  expect(refusal).toMatchObject({ status: "refused", dispatch: "not-dispatched" });
  const after = await peer.autoplay.startReceipt({ requestId: "a" });
  expect(after.receipt).toEqual(previous);
  expect(after.refusedSuccessor).toEqual(refusal);
  const next = after.decisionAfter;
  if (!next) throw new Error("Missing successor review");
  expect(next.requestId).toBe("a");
  expect(next.revision).not.toBe(review.revision);
  expect(await peer.autoplay.startReceipt({ requestId: "b" })).toEqual({
    receipt: refusal,
    decisionAfter: null,
  });
  const stale = await peer.autoplay.start({ requestId: "c", newDecisionAfter: review });
  expect(stale).toMatchObject({
    status: "guarded",
    priorStart: previous,
    refusedSuccessor: refusal,
    decisionAfter: next,
  });
  expect(disk.size).toBe(2);
  expect(await peer.autoplay.start(b)).toEqual(refusal);
  expect(await peer.autoplay.start({ ...b, newDecisionAfter: next })).toMatchObject({
    status: "refused",
  });
  expect(await peer.autoplay.startReceipt({})).toEqual(after);
  expect(calls.filter((x) => x === "activate")).toHaveLength(1);
  const accepted = await peer.autoplay.start({ requestId: "d", newDecisionAfter: next });
  expect(accepted.status).toBe("uncertain");
  expect(await peer.autoplay.startReceipt({ requestId: "a" })).toEqual({
    receipt: previous,
    decisionAfter: null,
  });
  expect(await peer.autoplay.startReceipt({})).toMatchObject({
    receipt: accepted,
    decisionAfter: { requestId: "d" },
  });
  expect(calls.filter((x) => x === "activate")).toHaveLength(2);
});

test("two callers cannot spend the same start decision during dispatch or after settlement", async () => {
  const { client, connect, game } = fixture();
  const first = await client.autoplay.start({ requestId: "a" });
  const { decisionAfter } = await client.autoplay.startReceipt({});
  if (!decisionAfter) throw new Error("Missing decision");
  const entering = barrier(),
    resume = barrier();
  let sent = 0;
  const start: Controller["game"]["autoplayStart"] = (call) =>
    Effect.promise(async () => {
      sent++;
      expect(call.options).not.toHaveProperty("newDecisionAfter");
      entering.open();
      await resume.wait;
      return { status: "indeterminate" as const };
    });
  Object.assign(game, { autoplayStart: start });
  const newStart = client.autoplay.start({ requestId: "b", newDecisionAfter: decisionAfter });
  await entering.wait;
  const c = { requestId: "c", newDecisionAfter: decisionAfter };
  try {
    expect(await connect().autoplay.start(c)).toMatchObject({
      status: "refused",
      dispatch: "not-dispatched",
    });
    const old = await connect().autoplay.startReceipt({ requestId: "a" });
    expect(old).toEqual({ receipt: first, decisionAfter: null });
  } finally {
    resume.open();
  }
  const previous = await newStart;
  expect(await connect().autoplay.start(c)).toMatchObject({
    status: "guarded",
    priorStart: previous,
  });
  expect(sent).toBe(1);
});

test("a lost final write leaves a possible activation across restart even after retention", async () => {
  const { host, boot, disk, client, calls } = fixture();
  const write = host.records.write;
  host.records.write = async (record, expected) =>
    expected === null ? write(record, expected) : false;
  const input = { requestId: "a", turns: 1 };
  await client.autoplay.start(input);
  for (const [id, stored] of disk) {
    disk.set(id, {
      ...stored,
      content: JSON.stringify({ ...JSON.parse(stored.content), createdAt: 1, updatedAt: 2 }),
    });
  }
  const peer = boot({
    ...host,
    identity: { serverInstanceId: "other", serverStartedAt: "later" },
  })();
  const read = await peer.autoplay.startReceipt({});
  expect(read).toMatchObject({
    receipt: { status: "uncertain", requestId: "a" },
    decisionAfter: { requestId: "a" },
  });
  if (!read.receipt) throw new Error("Missing recovered start");
  expect(await peer.autoplay.start(input)).toEqual(read.receipt);
  expect(await peer.autoplay.start({ requestId: "b" })).toMatchObject({
    status: "guarded",
    priorStart: read.receipt,
  });
  expect(calls.filter((x) => x === "activate")).toHaveLength(1);
});

test("receipts respect the actor and endpoint and reject invalid or missing history", async () => {
  const { client, host, disk, boot, calls } = fixture();
  await client.autoplay.start({ requestId: "a" });
  const otherActor = boot({ ...host, allowedActors: [{ actor: "guest" }] })("guest");
  const otherGame = boot({ ...host, target: { ...host.target, game: "other" } })();
  for (const peer of [otherActor, otherGame]) {
    expect(await peer.autoplay.startReceipt({ requestId: "a" })).toEqual({
      receipt: null,
      decisionAfter: null,
    });
    expect(await peer.autoplay.startReceipt({})).toEqual({ receipt: null, decisionAfter: null });
    expect(await peer.autoplay.start({ requestId: "a" })).toMatchObject({
      status: "refused",
      dispatch: "not-dispatched",
    });
  }
  const blocked = await otherActor.autoplay.start({ requestId: "different-id" });
  expect(blocked).toMatchObject({ status: "refused", dispatch: "not-dispatched" });
  expect(blocked).not.toHaveProperty("priorStart");
  expect(blocked).not.toHaveProperty("decisionAfter");
  const stored = disk.get("autoplay/a");
  if (!stored) throw new Error("Missing operation");
  const record = JSON.parse(stored.content);
  record.start.previous = "missing";
  disk.set("autoplay/a", { ...stored, content: JSON.stringify(record) });
  await expect(client.autoplay.startReceipt({})).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
  });
  await expect(client.autoplay.start({ requestId: "b" })).rejects.toMatchObject({
    code: "INTERNAL_SERVER_ERROR",
    defined: true,
  });
  expect(calls.filter((c) => c === "activate")).toHaveLength(1);
});

function controlledGame(observer = 2) {
  let returnPlayer = 0;
  const subject = fixture();
  let active = false,
    activations = 0;
  const stops: unknown[] = [];
  const observe = () => ({
    turn: 1,
    playerId: active ? observer : 0,
    isActive: active,
    isPaused: false,
    isPausedOrPending: false,
    turns: 1,
    returnAsPlayer: returnPlayer,
    observeAsPlayer: 2,
  });
  const native: Pick<
    Controller["game"],
    "autoplayStart" | "autoplayObserve" | "autoplayStop" | "autoplayConfigure"
  > = {
    autoplayObserve: (call) =>
      Effect.succeed({
        ...call,
        status: "matched",
        value: { kind: "observed", evidence: observe() },
      }),
    autoplayStart: (call) => {
      const before = observe();
      activations++;
      active = true;
      return Effect.succeed({
        ...call,
        status: "matched",
        value: {
          kind: "dispatched",
          before,
          preActivation: before,
          applied: [{ field: "active", value: true }],
        },
      });
    },
    autoplayConfigure: (call) =>
      Effect.succeed({
        ...call,
        status: "matched",
        value: {
          kind: "dispatched",
          before: observe(),
          applied: [{ field: "returnAsPlayer", value: 0 }],
        },
      }),
    autoplayStop: (call) => {
      stops.push(call.options);
      const before = observe();
      active = false;
      return Effect.succeed({
        ...call,
        status: "matched",
        value: {
          kind: "dispatched",
          before,
          applied: [
            { field: "returnAsPlayer", value: 0 },
            { field: "active", value: false },
          ],
        },
      });
    },
  };
  Object.assign(subject.game, native);
  return {
    ...subject,
    stops,
    activations: () => activations,
    player: () => observe().playerId,
    setReturnPlayer(playerId: number) {
      returnPlayer = playerId;
    },
    finish() {
      active = false;
    },
  };
}

test("a confirmed one-turn start remains reviewable after a lost response and inactive observation", async () => {
  const { client, host, boot, finish, activations } = controlledGame();
  const input = { requestId: "first", turns: 1, observeAsPlayer: 2 };
  await expect(
    client.autoplay.start(input).then(() => {
      throw new Error("lost reply");
    })
  ).rejects.toThrow("lost reply");
  finish();
  const other = boot({
    ...host,
    identity: { serverInstanceId: "new", serverStartedAt: "later" },
  })();
  expect(await other.autoplay.status({ requestId: "observe" })).toMatchObject({
    status: "confirmed",
    reason: "inactive",
  });
  const { receipt, decisionAfter } = await other.autoplay.startReceipt({});
  expect(receipt).toMatchObject({ status: "confirmed", reason: "activated", requestId: "first" });
  if (!receipt) throw new Error("Missing confirmed start");
  expect(await other.autoplay.start(input)).toEqual(receipt);
  expect(await other.autoplay.start({ ...input, requestId: "rerun" })).toMatchObject({
    status: "guarded",
    priorStart: receipt,
    decisionAfter,
  });
  expect(activations()).toBe(1);
});

test("a reviewed start does not gate status or return of control to the trusted player", async () => {
  const { client, stops, host, boot, player } = controlledGame();
  await client.autoplay.start({ requestId: "first", turns: 1, observeAsPlayer: 2 });
  const previous = await client.autoplay.startReceipt({});
  const observed = (bootId: string) =>
    boot({
      ...host,
      async observePlayer() {
        const trusted = await host.observePlayer();
        if (!trusted) return null;
        return {
          ...trusted,
          playerId: player(),
          target: { ...trusted.target, boot: bootId, epoch: 2 },
        };
      },
    })();
  const changed = observed("other");
  expect(await changed.autoplay.stop({ requestId: "changed" })).toMatchObject({
    dispatch: "not-dispatched",
    reason: "wrong-return-player",
  });
  expect(await changed.autoplay.start({ requestId: "other-boot" })).toMatchObject({
    status: "guarded",
    decisionAfter: previous.decisionAfter,
  });
  const same = observed("instance");
  const expectedTarget = {
    serverInstanceId: host.identity.serverInstanceId,
    target: { realm: "game", boot: "instance", epoch: 2 },
  } as const;
  expect(await same.autoplay.status({ requestId: "observe" })).toMatchObject({
    status: "confirmed",
    reason: "active",
    before: { playerId: 2, returnAsPlayer: 0 },
  });
  expect(
    await same.autoplay.configure({ requestId: "observe-config", returnAsPlayer: 2 })
  ).toMatchObject({ status: "refused", reason: "wrong-return-player", dispatch: "not-dispatched" });
  expect(
    await same.autoplay.configure({
      requestId: "control-config",
      returnAsPlayer: 0,
      expectedTarget,
    })
  ).toMatchObject({ status: "confirmed", reason: "configured" });
  expect(await same.autoplay.stop({ requestId: "wrong", returnAsPlayer: 2 })).toMatchObject({
    status: "refused",
    reason: "wrong-return-player",
    dispatch: "not-dispatched",
  });
  expect(await same.autoplay.stop({ requestId: "stop", expectedTarget })).toMatchObject({
    status: "confirmed",
    reason: "control-returned",
    after: { playerId: 0 },
  });
  expect(stops).toEqual([{ returnAsPlayer: 0 }]);
  expect(await client.autoplay.startReceipt({})).toEqual(previous);
});

test("a definitely unsent first attempt does not require a decision or permit UUID reuse", async () => {
  const { client, calls } = fixture();
  const refusal = await client.autoplay.start({ requestId: "a", returnAsPlayer: 3 });
  expect(refusal).toMatchObject({ status: "refused", dispatch: "not-dispatched" });
  expect(await client.autoplay.startReceipt({ requestId: "a" })).toEqual({
    receipt: refusal,
    decisionAfter: null,
  });
  expect(await client.autoplay.startReceipt({})).toEqual({ receipt: null, decisionAfter: null });
  expect(await client.autoplay.start({ requestId: "a", turns: 2 })).toMatchObject({
    status: "refused",
    reason: "request-conflict",
  });
  expect(await client.autoplay.start({ requestId: "b" })).toMatchObject({ status: "uncertain" });
  expect(calls.filter((x) => x === "activate")).toHaveLength(1);
});

test("an admission refused by storage leaves the reviewed decision available", async () => {
  const { client, host, calls } = fixture();
  await client.autoplay.start({ requestId: "a" });
  const read = await client.autoplay.startReceipt({});
  if (!read.decisionAfter) throw new Error("Missing review");
  const write = host.records.write;
  host.records.write = async () => false;
  const input = { requestId: "b", newDecisionAfter: read.decisionAfter };
  expect(await client.autoplay.start(input)).toMatchObject({
    status: "refused",
    dispatch: "not-dispatched",
  });
  expect(await client.autoplay.startReceipt({})).toEqual(read);
  host.records.write = write;
  expect(await client.autoplay.start(input)).toMatchObject({ status: "uncertain" });
  expect(calls.filter((x) => x === "activate")).toHaveLength(2);
});

test("receipt lookup and a missing review require no live connection", async () => {
  const { client, host, boot, calls } = fixture();
  const input = { requestId: "a" };
  const original = await client.autoplay.start(input);
  let probes = 0;
  const offline = boot({
    ...host,
    async observePlayer() {
      probes++;
      throw new Error("offline");
    },
  })();
  const receipt = await offline.autoplay.startReceipt({});
  expect(receipt.receipt).toEqual(original);
  expect(await offline.autoplay.startReceipt(input)).toEqual(receipt);
  expect(await offline.autoplay.start(input)).toEqual(original);
  expect(await offline.autoplay.start({ requestId: "rerun" })).toMatchObject({
    status: "guarded",
    priorStart: original,
    decisionAfter: receipt.decisionAfter,
  });
  expect(probes).toBe(0);
  expect(calls.filter((c) => c === "activate")).toHaveLength(1);
});

test("review fields are closed, start-only and never taken from a caller on stop", async () => {
  const { client, calls } = fixture();
  const review = { requestId: "previous", revision: "v1" };
  for (const invalid of [
    { requestId: "previous" },
    { ...review, revision: "" },
    { ...review, actor: "editor" },
  ]) {
    const input = { requestId: "next", newDecisionAfter: invalid };
    await expect(
      client.autoplay.start(input as Parameters<typeof client.autoplay.start>[0])
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  }
  const misplaced = { requestId: "stop", newDecisionAfter: review };
  await expect(client.autoplay.stop(misplaced)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await expect(client.autoplay.startReceipt(misplaced)).rejects.toMatchObject({
    code: "BAD_REQUEST",
  });
  expect(calls).toEqual([]);
});

test("an unassigned observer has no authority without the recorded game document", async () => {
  const { client, host, boot, stops, setReturnPlayer } = controlledGame(-1);
  const unassigned = (gameBoot: string) =>
    boot({
      ...host,
      async observePlayer() {
        const trusted = await host.observePlayer();
        return (
          trusted && { ...trusted, playerId: -1, target: { ...trusted.target, boot: gameBoot } }
        );
      },
    })();
  expect(await unassigned("instance").autoplay.start({ requestId: "unassigned" })).toMatchObject({
    status: "refused",
    dispatch: "not-dispatched",
  });
  expect(await client.autoplay.startReceipt({})).toEqual({ receipt: null, decisionAfter: null });
  await client.autoplay.start({ requestId: "controller", observeAsPlayer: 2, turns: 1 });
  expect(await unassigned("changed").autoplay.stop({ requestId: "wrong" })).toMatchObject({
    status: "refused",
    dispatch: "not-dispatched",
  });
  setReturnPlayer(1);
  expect(await unassigned("instance").autoplay.stop({ requestId: "mismatched" })).toMatchObject({
    status: "refused",
    dispatch: "not-dispatched",
  });
  setReturnPlayer(0);
  expect(await unassigned("instance").autoplay.stop({ requestId: "right" })).toMatchObject({
    status: "confirmed",
    reason: "control-returned",
  });
  expect(stops).toEqual([{ returnAsPlayer: 0 }]);
});
