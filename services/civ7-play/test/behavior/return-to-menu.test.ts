import { expect, mock, test } from "bun:test";
import { Effect } from "effect";
import {
  activeParticipant,
  actor,
  client,
  type Invocation,
  matched,
  observed,
} from "../support/service/recording.js";

const requestId = "confirmed-return";
const input = { requestId, expectedTurn: activeParticipant.turn };
const participant: Invocation = { ...actor, playerId: 7, permissions: ["read", "returnToMenu"] };
const call = { requestId, target: participant.target };
const active = { ...activeParticipant, playerId: 7, observerId: 7 };

function unexpected(): never {
  throw new Error("Unexpected Controller operation");
}

test("leaving requires its own grant on a verified game", async () => {
  const game = { returnToMenuObserve: unexpected, returnToMenuSend: unexpected };
  for (const invocation of [
    { ...participant, permissions: [...actor.permissions, "begin", "restart"] },
    { ...participant, permissions: ["returnToMenu"] },
    { ...participant, playerId: -1 },
    { ...participant, target: { ...actor.target, realm: "shell" } },
    { ...participant, target: { ...actor.target, epoch: 0 } },
  ] satisfies Invocation[]) {
    expect(await client(game, invocation).session.returnToMenu(input)).toEqual({
      requestId,
      dispatch: "not-dispatched",
      reason: "permission-denied",
    });
  }
});

test("returnToMenu rejects malformed input before observing or sending", async () => {
  const controller = mock(unexpected);
  const play = client(
    { returnToMenuObserve: controller, returnToMenuSend: controller },
    participant
  );
  // @ts-expect-error A bare Begin or Restart input cannot authorize leaving.
  await expect(play.session.returnToMenu({ requestId })).rejects.toMatchObject({
    code: "BAD_REQUEST",
  });
  for (const extra of [
    { expectedTurn: -1 },
    { expectedTurn: 1.5 },
    { target: participant.target },
    { playerId: 7 },
    { expected: active },
    { force: true },
    { quit: true },
  ]) {
    await expect(play.session.returnToMenu({ ...input, ...extra })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  }
  expect(controller).not.toHaveBeenCalled();
});

test("returning to menu checks only the dedicated observation and sends once without claiming arrival", async () => {
  const events: string[] = [];
  const play = client(
    {
      returnToMenuObserve(query) {
        events.push("observe");
        expect(query).toEqual(call);
        return observed(query, active);
      },
      returnToMenuSend(send) {
        events.push("send");
        expect(send).toEqual({ ...call, expected: active });
        return matched(send, { kind: "dispatched" as const });
      },
      turnObserve: unexpected,
      mapSummary: unexpected,
      restartObserve: unexpected,
      restartSend: unexpected,
      beginObserve: unexpected,
      beginSend: unexpected,
    },
    participant
  );
  expect(await play.session.returnToMenu(input)).toEqual({
    requestId,
    dispatch: "sent",
    reason: "return-to-menu-dispatched",
  });
  expect(events).toEqual(["observe", "send"]);
});

test("a missing menu binding cannot fall back to another action", async () => {
  for (const game of [{}, { returnToMenuObserve: unexpected }, { returnToMenuSend: unexpected }]) {
    const play = client({ ...game, restartSend: unexpected }, participant);
    expect(await play.session.returnToMenu(input)).toEqual({
      requestId,
      dispatch: "not-dispatched",
      reason: "unsupported",
    });
  }
});

test("the same boot cannot authorize leaving after participant, observer or progress changes", async () => {
  const waiting = { ...active };
  Reflect.set(waiting, "loadingState", "WaitingForUIReady");
  const noTurn = { ...active };
  Reflect.deleteProperty(noTurn, "turn");
  for (const [evidence, reason] of [
    [{ ...active, playerId: 8, observerId: 8 }, "player-changed"],
    [{ ...active, observerId: 8 }, "player-changed"],
    [{ ...active, turn: active.turn + 1 }, "turn-changed"],
    [{ ...active, turn: active.turn - 1 }, "turn-changed"],
    [waiting, "inconsistent-observation"],
    [noTurn, "inconsistent-observation"],
  ] as const) {
    const play = client(
      {
        returnToMenuObserve: (query) => observed(query, evidence),
        returnToMenuSend: unexpected,
      },
      participant
    );
    expect(await play.session.returnToMenu(input)).toEqual({
      requestId,
      dispatch: "not-dispatched",
      reason,
    });
  }
});

test("missing, blocked and unrelated menu observations leave the game untouched", async () => {
  for (const read of [
    Effect.succeed({ status: "indeterminate" } as const),
    matched(call, { kind: "refused", reason: "blocked" } as const),
    matched(call, { kind: "replaced" } as const),
    observed({ ...call, requestId: "different" }, active),
    observed({ ...call, target: { ...call.target, boot: "B" } }, active),
    observed({ ...call, target: { ...call.target, epoch: 2 } }, active),
  ]) {
    const play = client(
      { returnToMenuObserve: () => read, returnToMenuSend: unexpected },
      participant
    );
    expect(await play.session.returnToMenu(input)).toEqual({
      requestId,
      dispatch: "not-dispatched",
      reason: "unavailable",
    });
  }
});

test("a late native refusal is distinct from an ambiguous exit attempt and never triggers replay", async () => {
  const dispatched = { kind: "dispatched" } as const;
  for (const [reply, dispatch] of [
    [matched(call, { kind: "refused", reason: "changed" } as const), "not-dispatched"],
    [Effect.succeed({ status: "indeterminate" } as const), "indeterminate"],
    [matched(call, { kind: "indeterminate" } as const), "indeterminate"],
    [matched({ ...call, requestId: "another" }, dispatched), "indeterminate"],
    [matched({ ...call, target: { ...call.target, realm: "shell" } }, dispatched), "indeterminate"],
    [matched({ ...call, target: { ...call.target, boot: "B" } }, dispatched), "indeterminate"],
    [matched({ ...call, target: { ...call.target, epoch: 2 } }, dispatched), "indeterminate"],
  ] as const) {
    const events: string[] = [];
    const play = client(
      {
        returnToMenuObserve(query) {
          events.push("observe");
          return observed(query, active);
        },
        returnToMenuSend() {
          events.push("send");
          return reply;
        },
      },
      participant
    );
    expect(await play.session.returnToMenu(input)).toMatchObject({ requestId, dispatch });
    expect(events).toEqual(["observe", "send"]);
  }
});
