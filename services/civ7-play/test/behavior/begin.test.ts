import { expect, mock, test } from "bun:test";
import { Effect } from "effect";
import {
  actor,
  client,
  type Invocation,
  matched,
  observed,
  waiting,
} from "../support/service/recording.js";

const input = { requestId: "deliberate-begin" };
const participant: Invocation = { ...actor, playerId: 7, permissions: ["read", "begin"] };
const call = { ...input, target: participant.target };
const ready = { ...waiting, playerId: 7, observerId: 7 };

function unexpected(): never {
  throw new Error("Unexpected Controller operation");
}

test("Begin requires a verified player, a game target and its own grant", async () => {
  const game = { beginObserve: unexpected, beginSend: unexpected };
  for (const invocation of [
    { ...participant, permissions: ["read", "restart"] },
    { ...participant, permissions: ["begin"] },
    { ...participant, playerId: -1 },
    { ...participant, target: { ...actor.target, realm: "shell" } },
    { ...participant, target: { ...actor.target, epoch: 0 } },
  ] satisfies Invocation[]) {
    expect(await client(game, invocation).session.begin(input)).toEqual({
      ...input,
      dispatch: "not-dispatched",
      reason: "permission-denied",
    });
  }
});

test("begin rejects malformed input before observing or sending", async () => {
  const controller = mock(unexpected);
  const play = client({ beginObserve: controller, beginSend: controller }, participant);
  for (const extra of [
    { target: participant.target },
    { playerId: 7 },
    { expected: ready },
    { expectedTurn: 1 },
    { loadingState: "WaitingForUIReady" },
    { permissions: ["read", "begin"] },
  ]) {
    await expect(play.session.begin({ ...input, ...extra })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  }
  expect(controller).not.toHaveBeenCalled();
});

test("Begin uses only the manual readiness operations, even without turn controls", async () => {
  const events: string[] = [];
  const play = client(
    {
      beginObserve(query) {
        events.push("read");
        expect(query).toEqual(call);
        return observed(query, ready);
      },
      beginSend(send) {
        events.push("send");
        expect(send).toEqual({ ...call, expected: ready });
        return matched(send, { kind: "dispatched" as const });
      },
      mapSummary: unexpected,
      restartSend: unexpected,
      turnSend: unexpected,
    },
    participant
  );
  expect(await play.session.begin(input)).toEqual({
    ...input,
    dispatch: "sent",
    reason: "begin-dispatched",
  });
  expect(events).toEqual(["read", "send"]);
});

test("neither a map summary nor an incomplete Begin binding can authorize a send", async () => {
  for (const game of [{}, { beginObserve: unexpected }, { beginSend: unexpected }]) {
    const play = client({ ...game, mapSummary: unexpected }, participant);
    expect(await play.session.begin(input)).toEqual({
      ...input,
      dispatch: "not-dispatched",
      reason: "unsupported",
    });
  }
});

test("Begin withholds notification if readiness, participant or game changes", async () => {
  const started = { ...ready };
  const alreadyNotified = { ...ready };
  const missing = { ...ready };
  Reflect.set(started, "loadingState", "GameStarted");
  Reflect.set(alreadyNotified, "loadingState", "WaitingToStart");
  Reflect.deleteProperty(missing, "loadingState");
  for (const read of [
    Effect.succeed({ status: "indeterminate" } as const),
    matched(call, { kind: "refused", reason: "blocked" } as const),
    observed(call, started),
    observed(call, alreadyNotified),
    observed(call, missing),
    observed(call, { ...ready, observerId: 0 }),
    observed(call, { ...ready, playerId: 0, observerId: 0 }),
    observed({ ...call, requestId: "other" }, ready),
    observed({ ...call, target: { ...call.target, boot: "B" } }, ready),
    observed({ ...call, target: { ...call.target, epoch: 2 } }, ready),
  ]) {
    const play = client({ beginObserve: () => read, beginSend: unexpected }, participant);
    expect((await play.session.begin(input)).dispatch).toBe("not-dispatched");
  }
});

test("Begin distinguishes a native refusal from response loss without retry or post-read", async () => {
  for (const [reply, dispatch] of [
    [matched(call, { kind: "dispatched", returned: true } as const), "sent"],
    [matched(call, { kind: "refused", reason: "changed" } as const), "not-dispatched"],
    [Effect.succeed({ status: "indeterminate" } as const), "indeterminate"],
    [matched(call, { kind: "indeterminate" } as const), "indeterminate"],
    [
      matched({ ...call, target: { ...call.target, boot: "B" } }, { kind: "dispatched" } as const),
      "indeterminate",
    ],
  ] as const) {
    const events: string[] = [];
    const play = client(
      {
        beginObserve(query) {
          events.push("read");
          return observed(query, ready);
        },
        beginSend() {
          events.push("send");
          return reply;
        },
      },
      participant
    );
    expect(await play.session.begin(input)).toMatchObject({ ...input, dispatch });
    expect(events).toEqual(["read", "send"]);
  }
});
