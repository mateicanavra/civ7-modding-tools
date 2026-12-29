import { expect, test } from "bun:test";
import { Effect } from "effect";
import { actor, client, matched, observed, ready } from "../support/service/recording.js";

const request = { requestId: "turn-1" };

function unexpectedSend(): never {
  throw new Error("Unexpected end-turn dispatch");
}

test("turn permission cannot supply a missing sender on a read binding", async () => {
  let reads = 0;
  const play = client({
    turnObserve: (call) => {
      reads++;
      return observed(call, ready);
    },
  });
  expect(await play.turn.check(request)).toMatchObject({
    available: true,
    dispatch: "not-dispatched",
  });
  expect(reads).toBe(1);
  expect(await play.turn.request(request)).toMatchObject({
    status: "refused",
    reason: "unsupported",
    dispatch: "not-dispatched",
    available: false,
  });
  expect(reads).toBe(1);
});

test("read-only check does not grant a subsequent send", async () => {
  const play = client(
    { turnObserve: (call) => observed(call, ready), turnSend: unexpectedSend },
    { ...actor, permissions: ["read"] }
  );
  expect(await play.turn.check(request)).toMatchObject({
    available: true,
    dispatch: "not-dispatched",
  });
  expect(await play.turn.request(request)).toMatchObject({
    status: "refused",
    reason: "permission-denied",
    dispatch: "not-dispatched",
  });
});

test("stale choice and unreadable native availability never send", async () => {
  const play = client({ turnObserve: (call) => observed(call, ready), turnSend: unexpectedSend });
  expect(await play.turn.request({ ...request, expectedTurn: 40 })).toMatchObject({
    reason: "stale-turn",
  });
  for (const snapshot of [
    { ...ready, canEndTurn: false },
    { ...ready, hasSentTurnComplete: true },
    { ...ready, playerId: 1 },
    { ...ready, canUnreadyTurn: true },
    { ...ready, endTurnDisabled: true },
    { ...ready, autoplayActive: true },
  ]) {
    const blocked = client({
      turnObserve: (call) => observed(call, snapshot),
      turnSend: unexpectedSend,
    });
    expect(await blocked.turn.request(request)).toMatchObject({
      available: false,
      dispatch: "not-dispatched",
    });
  }
});

test.each([
  ["A", 1, 42, false, "confirmed", "turn-advanced"],
  ["A", 1, 41, true, "guarded", "turn-complete-sent"],
  ["A", 1, 41, false, "uncertain", "no-state-change"],
  ["B", 1, 42, false, "uncertain", "missing-postcondition"],
  ["A", 2, 42, false, "uncertain", "missing-postcondition"],
] as const)(
  "reconciles boot %s epoch %d turn %d acknowledgement %s",
  async (boot, epoch, turn, sent, status, reason) => {
    let sends = 0;
    const play = client({
      turnObserve: (call) =>
        !sends
          ? observed(call, ready)
          : observed(
              { ...call, target: { ...call.target, boot, epoch } },
              { ...ready, turn, hasSentTurnComplete: sent }
            ),
      turnSend: (call) => {
        expect(call.expected).toEqual(ready);
        sends++;
        return matched(call, {
          kind: "dispatched" as const,
          before: ready,
          applied: [{ field: "endTurn" as const, value: true as const }],
        });
      },
    });
    expect(await play.turn.request(request)).toMatchObject({
      dispatch: "sent",
      status,
      reason,
      noRepeat: status !== "confirmed",
    });
    expect(sends).toBe(1);
  }
);

test("ambiguous delivery neither resends nor credits a different request", async () => {
  for (const mismatch of [true, false]) {
    let sends = 0;
    const play = client({
      turnObserve: (call) => observed(call, ready),
      turnSend: (call) => {
        sends++;
        return mismatch
          ? matched(
              { ...call, requestId: "later" },
              {
                kind: "dispatched" as const,
                before: ready,
                applied: [{ field: "endTurn" as const, value: true as const }],
              }
            )
          : Effect.succeed({ status: "indeterminate" });
      },
    });
    expect(await play.turn.request(request)).toMatchObject({
      dispatch: "indeterminate",
      status: "uncertain",
      noRepeat: true,
    });
    expect(sends).toBe(1);
  }
});
