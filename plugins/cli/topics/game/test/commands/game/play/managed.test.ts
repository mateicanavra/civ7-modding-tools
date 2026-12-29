import { Data, Effect } from "effect";
import { expect, test, vi } from "vitest";
import endTurn from "../../../../src/commands/game/play/end-turn";
import notifications from "../../../../src/commands/game/play/notifications/list";
import priorities from "../../../../src/commands/game/play/priorities";
import city from "../../../../src/commands/game/play/ready-city";
import unit from "../../../../src/commands/game/play/unit/ready";
import type { Invocation } from "../../../../src/services";
import { run } from "../../../run";

function fixture() {
  const invocation: Invocation = {
    actor: "fixture",
    playerId: 2,
    target: { realm: "game", boot: "fixture", epoch: 5 },
    permissions: ["read", "turn"],
  };
  const identify = vi.fn(() => Effect.succeed({ invocation, observedTurn: 17 }));
  const refuse = () => vi.fn(() => Effect.succeed({ status: "refused", reason: "no admission" }));
  const play = {
    turn: { check: refuse(), request: refuse() },
    notifications: { current: refuse() },
    city: { ready: refuse() },
    unit: { ready: refuse() },
    attention: { priorities: refuse() },
  };
  const withInvocation = vi.fn(() => play);
  const tuner = {};
  const bindings = { resources: { get: () => tuner }, clients: { play: { withInvocation } } };
  return { identify, bindings, play, tuner, invocation, withInvocation };
}

test("turn check only reads readiness", async () => {
  const { identify, bindings, play, tuner, withInvocation, invocation } = fixture();
  const command = endTurn(identify);
  const result = await run(command, [], bindings);
  expect(identify).toHaveBeenCalledWith(tuner, "read");
  expect(withInvocation).toHaveBeenCalledWith({ invocation });
  expect(result).toEqual({ status: "refused", reason: "no admission" });
  expect(play.turn.check).toHaveBeenCalledTimes(1);
  expect(play.turn.request).not.toHaveBeenCalled();
});

test("send cannot bypass shared admission even if local Play would allow it", async () => {
  const { identify, bindings, withInvocation, play } = fixture();
  play.turn.request.mockReturnValue(Effect.succeed({ status: "confirmed", reason: "fixture" }));
  const result = await run(endTurn(identify), ["--send"], bindings);
  expect(result).toMatchObject({
    source: "cli",
    status: "not-dispatched",
    dispatch: "not-dispatched",
    reason: expect.stringContaining("shared Local API"),
  });
  expect(identify).not.toHaveBeenCalled();
  expect(withInvocation).not.toHaveBeenCalled();
  expect(play.turn.request).not.toHaveBeenCalled();
});

test("an unverified player cannot acquire a Play client", async () => {
  class MissingPlayer extends Data.TaggedError("MissingPlayer") {
    override readonly message = "No local player";
  }
  const { bindings, withInvocation } = fixture();
  const result = await run(
    endTurn(() => Effect.fail(new MissingPlayer())),
    [],
    bindings
  );
  expect(result).toEqual({ source: "cli", status: "not-dispatched", reason: "No local player" });
  expect(withInvocation).not.toHaveBeenCalled();
});

test("player read selection and bounds are preserved", async () => {
  const { identify, bindings, play } = fixture();
  const id = { owner: 2, id: 0, type: 4 };
  await run(city(identify), ["--city-id", JSON.stringify(id)], bindings);
  expect(play.city.ready).toHaveBeenCalledWith({
    requestId: expect.any(String),
    cityId: id,
    maxOperations: 96,
  });
  await run(unit(identify), ["--unit-id", JSON.stringify(id), "--radius", "0"], bindings);
  expect(play.unit.ready).toHaveBeenCalledWith({
    requestId: expect.any(String),
    unitId: id,
    maxOperations: 96,
    radius: 0,
  });
  await run(notifications(identify), ["--max", "1"], bindings);
  expect(play.notifications.current).toHaveBeenCalledWith({
    requestId: expect.any(String),
    maxNotifications: 1,
  });
  await run(priorities(identify), ["--no-battlefield"], bindings);
  expect(play.attention.priorities).toHaveBeenCalledWith(
    expect.objectContaining({ includeBattlefield: false })
  );
  expect(play.turn.request).not.toHaveBeenCalled();
});

test("invalid requests do not start identification or send a turn", async () => {
  const { identify, bindings } = fixture();
  for (const [command, argv] of [
    [endTurn(identify), ["--actor", "guest", "--send"]],
    [endTurn(identify), ["--force"]],
    [city(identify), ["--city-id", '{"owner":0}']],
    [unit(identify), ["--unit-id", "null"]],
    [unit(identify), ["--radius", "6"]],
    [priorities(identify), ["--max", "101"]],
    [notifications(identify), ["--max", "0"]],
  ] as const)
    await expect(run(command, [...argv], bindings)).rejects.toThrow();
  expect(identify).not.toHaveBeenCalled();
});
