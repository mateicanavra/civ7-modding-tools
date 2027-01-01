import { expect, mock, test } from "bun:test";
import { Effect } from "effect";
import {
  actor,
  client,
  type Invocation,
  matched,
  type Observation,
  observed,
  restartable,
} from "../support/service/recording.js";

const input = { requestId: "one-restart" };
const operator: Invocation = { ...actor, playerId: 7, permissions: ["read", "restart"] };

const eligible = { ...restartable, playerId: 7, observerId: 7 };

function unexpected(): never {
  throw new Error("Unexpected Controller operation");
}

test("only an authorized player on a verified game may request Restart", async () => {
  const game = { restartObserve: unexpected, restartSend: unexpected };
  for (const invocation of [
    actor,
    { ...operator, permissions: ["read"] },
    { ...operator, permissions: ["restart"] },
    { ...operator, actor: " " },
    { ...operator, playerId: -1 },
    { ...operator, target: { ...actor.target, realm: "shell" } },
    { ...operator, target: { ...actor.target, epoch: 0 } },
  ] satisfies Invocation[]) {
    expect(await client(game, invocation).session.restart(input)).toEqual({
      ...input,
      dispatch: "not-dispatched",
      reason: "permission-denied",
    });
  }
});

test("restart rejects malformed input before observing or sending", async () => {
  const controller = mock(unexpected);
  const play = client({ restartObserve: controller, restartSend: controller }, operator);
  for (const extra of [
    { target: actor.target },
    { playerId: 7 },
    { permissions: ["restart"] },
    { expectedTurn: 1 },
    { mapSeed: 0 },
    { gameSeed: -1 },
    { begin: true },
    { force: true },
  ]) {
    await expect(play.session.restart({ ...input, ...extra })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  }
  expect(controller).not.toHaveBeenCalled();
});

test("a missing Restart capability cannot fall back to another operation", async () => {
  for (const game of [{}, { restartObserve: unexpected }, { restartSend: unexpected }]) {
    expect(await client(game, operator).session.restart(input)).toEqual({
      ...input,
      dispatch: "not-dispatched",
      reason: "unsupported",
    });
  }
});

test("Restart sends once against the observed player and game without inferring a new world", async () => {
  const calls: (Observation & ({ expectedPlayerId: number } | { expected: typeof eligible }))[] =
    [];
  const play = client(
    {
      restartObserve(call) {
        calls.push(call);
        return observed(call, eligible);
      },
      restartSend(call) {
        calls.push(call);
        return matched(call, { kind: "dispatched" as const });
      },
    },
    operator
  );
  expect(await play.session.restart(input)).toEqual({
    ...input,
    dispatch: "sent",
    reason: "restart-dispatched",
  });
  expect(calls).toEqual([
    { ...input, target: actor.target, expectedPlayerId: 7 },
    { ...input, target: actor.target, expected: eligible },
  ]);
});

test("each disqualifying native fact independently prevents Restart", async () => {
  const missing = { ...eligible };
  Reflect.deleteProperty(missing, "isSavedGame");
  const loading = { ...eligible };
  Reflect.set(loading, "loadingState", "WaitingToStart");
  for (const [evidence, reason] of [
    [{ ...eligible, isSavedGame: true }, "saved-game"],
    [{ ...eligible, isNetworkMultiplayer: true }, "multiplayer"],
    [{ ...eligible, isMultiplayer: true }, "multiplayer"],
    [{ ...eligible, isHotseat: true }, "multiplayer"],
    [{ ...eligible, previousAgeCount: 1 }, "previous-age"],
    [{ ...eligible, mapScript: "{base}/maps/EarthHuGe.CiV7Map" }, "huge-map"],
    [{ ...eligible, playerId: 0, observerId: 0 }, "inconsistent-observation"],
    [{ ...eligible, observerId: 0 }, "inconsistent-observation"],
    [missing, "inconsistent-observation"],
    [loading, "inconsistent-observation"],
  ] as const) {
    const play = client(
      {
        restartObserve: (call) => observed(call, evidence),
        restartSend: unexpected,
      },
      operator
    );
    expect(await play.session.restart(input)).toEqual({
      ...input,
      dispatch: "not-dispatched",
      reason,
    });
  }
});

test("a missing or mismatched observation stops before the Restart sender", async () => {
  const call = { ...input, target: actor.target };
  for (const read of [
    Effect.succeed({ status: "indeterminate" } as const),
    matched(call, { kind: "refused", reason: "blocked" } as const),
    observed({ ...call, requestId: "another" }, eligible),
    observed({ ...call, target: { ...actor.target, boot: "B" } }, eligible),
    observed({ ...call, target: { ...actor.target, epoch: 2 } }, eligible),
  ]) {
    const play = client({ restartObserve: () => read, restartSend: unexpected }, operator);
    expect(await play.session.restart(input)).toEqual({
      ...input,
      dispatch: "not-dispatched",
      reason: "unavailable",
    });
  }
});

test("Restart distinguishes proven refusal from uncertainty without retry or a replacement read", async () => {
  const call = { ...input, target: actor.target };
  const dispatched = { kind: "dispatched" } as const;
  const changed = { kind: "refused", reason: "changed" } as const;
  for (const [receipt, dispatch] of [
    [Effect.succeed({ status: "refused" } as const), "not-dispatched"],
    [Effect.succeed({ status: "unavailable" } as const), "not-dispatched"],
    [matched(call, changed), "not-dispatched"],
    [Effect.succeed({ status: "indeterminate" } as const), "indeterminate"],
    [matched(call, { kind: "indeterminate" } as const), "indeterminate"],
    [matched(call, { kind: "replaced" } as const), "indeterminate"],
    [matched(call, { ...dispatched, unexpected: true }), "indeterminate"],
    [matched({ ...call, requestId: "another" }, changed), "indeterminate"],
    [matched({ ...call, requestId: "another" }, dispatched), "indeterminate"],
    [matched({ ...call, target: { ...actor.target, boot: "B" } }, dispatched), "indeterminate"],
    [matched({ ...call, target: { ...actor.target, epoch: 2 } }, dispatched), "indeterminate"],
  ] as const) {
    const events: string[] = [];
    const play = client(
      {
        restartObserve(observation) {
          events.push("read");
          return observed(observation, eligible);
        },
        restartSend() {
          events.push("send");
          return receipt;
        },
      },
      operator
    );
    expect(await play.session.restart(input)).toMatchObject({ ...input, dispatch });
    expect(events).toEqual(["read", "send"]);
  }
});
