import { ux } from "@oclif/core";
import { Effect } from "effect";
import { expect, test, vi } from "vitest";
import watch from "../../../../src/commands/game/watch";
import type { Invocation } from "../../../../src/services";
import { run } from "../../../run";

const cityId = { owner: 0, id: 33, type: 1 };
const blocking = { owner: 0, id: 11, type: 20 };
const foreign = { ...blocking, owner: 1 };
const untyped = { ...blocking, type: 0 };
const decision = { isEndTurnBlocking: true, notificationId: blocking, target: cityId };

function observer(
  hud: {
    selectedCityId: typeof cityId | null;
    blockingNotificationId?: typeof blocking;
    nextDecision?: typeof decision;
  } = { selectedCityId: cityId }
) {
  const actor: Invocation = {
    actor: "fixture",
    playerId: 0,
    target: { realm: "game", boot: "first", epoch: 4 },
    permissions: ["read"],
  };
  const identify = vi.fn(() => Effect.succeed({ invocation: actor, observedTurn: 5 }));
  const unitId = { owner: 0, id: 101, type: 26 };
  const shared = { playerId: 0, turn: 5, truncated: false };
  const current = vi.fn(() =>
    Effect.succeed({
      status: "confirmed",
      value: { ...shared, ...hud, firstReadyUnitId: unitId, notifications: [] },
    })
  );
  const unit = vi.fn(() =>
    Effect.succeed({ status: "confirmed", value: { ...shared, unitId, legalOperations: null } })
  );
  const city = vi.fn(() =>
    Effect.succeed({
      status: "confirmed",
      value: { ...shared, cityId, legalOperations: null },
    })
  );
  const withInvocation = vi.fn(() => ({
    notifications: { current },
    unit: { ready: unit },
    city: { ready: city },
  }));
  const bindings = { clients: { play: { withInvocation } }, resources: { get: () => ({}) } };
  const append = vi.fn(async (_path: string, _line: string) => {});
  return {
    command: watch(identify, append),
    bindings,
    append,
    identify,
    current,
    unit,
    city,
    unitId,
    withInvocation,
  };
}

test("every streamed sample verifies its actor and appends exactly what was printed", async () => {
  const { command, bindings, append, identify, current, unit, city, unitId } = observer();
  const output = vi.spyOn(ux, "stdout").mockImplementation(() => {});
  try {
    const result = await run(
      command,
      [
        "--count",
        "2",
        "--interval-ms",
        "0",
        "--include-ready-unit",
        "--include-ready-city",
        "--jsonl",
        "--artifact",
        "requested.jsonl",
      ],
      bindings
    );
    expect(result).toEqual({ ok: true, observations: [] });
    expect(output).toHaveBeenCalledTimes(2);
    expect(append).toHaveBeenCalledTimes(2);
    expect(identify).toHaveBeenCalledTimes(2);
    expect(identify).toHaveBeenCalledWith(expect.anything(), "read");
    expect(current).toHaveBeenCalledTimes(2);
    expect(unit).toHaveBeenCalledWith(expect.objectContaining({ unitId }));
    expect(city).toHaveBeenCalledTimes(2);
    for (const [i, [line]] of output.mock.calls.entries()) {
      expect(append.mock.calls[i]).toEqual(["requested.jsonl", line]);
      expect(JSON.parse(String(line))).toMatchObject({
        index: i + 1,
        turn: 5,
        ok: true,
        risk: "read",
        target: { boot: "first" },
        readyUnit: { unitId, legalOperations: null },
      });
    }
  } finally {
    output.mockRestore();
  }
});

test("a failed artifact append retains the write error and stops collection", async () => {
  const { command, bindings, append, current } = observer();
  const failure = Object.assign(new Error("volume full"), { code: "ENOSPC" });
  append.mockRejectedValueOnce(failure);
  await expect(
    run(command, ["--count", "2", "--json", "--artifact", "requested.jsonl"], bindings)
  ).rejects.toBe(failure);
  expect(current).toHaveBeenCalledTimes(1);
  expect(append).toHaveBeenCalledTimes(1);
});

test("records an error, never a composed success, across a turn change", async () => {
  const { command, bindings, city } = observer();
  city.mockReturnValueOnce(
    Effect.succeed({
      status: "confirmed",
      value: {
        playerId: 0,
        turn: 6,
        truncated: false,
        cityId,
        legalOperations: null,
      },
    })
  );
  const result = await run(command, ["--json", "--include-ready-city"], bindings);
  expect(result).toMatchObject({
    ok: false,
    observations: [
      { ok: false, staleGuard: "error", turn: null, error: expect.stringMatching(/changed/) },
    ],
  });
});
test("matches an unselected city to the same blocking decision without overriding selection", async () => {
  const { command, bindings, city } = observer({
    selectedCityId: null,
    blockingNotificationId: blocking,
    nextDecision: decision,
  });
  const result = await run(command, ["--json", "--include-ready-city"], bindings);
  expect(result).toMatchObject({ ok: true, observations: [{ readyCity: { cityId } }] });
  expect(city).toHaveBeenCalledExactlyOnceWith({
    requestId: expect.any(String),
    maxOperations: 96,
  });
});

test.each([
  {
    selectedCityId: { ...cityId, id: 34 },
    blockingNotificationId: blocking,
    nextDecision: decision,
  },
  { selectedCityId: { ...cityId, type: 4 } },
  {
    selectedCityId: null,
    blockingNotificationId: foreign,
    nextDecision: { ...decision, notificationId: foreign },
  },
  {
    selectedCityId: null,
    blockingNotificationId: untyped,
    nextDecision: { ...decision, notificationId: untyped },
  },
  { selectedCityId: null, blockingNotificationId: { ...blocking, id: 12 }, nextDecision: decision },
  {
    selectedCityId: null,
    blockingNotificationId: { ...blocking, type: 10 },
    nextDecision: decision,
  },
  {
    selectedCityId: null,
    blockingNotificationId: blocking,
    nextDecision: { ...decision, target: { ...cityId, id: 34 } },
  },
  {
    selectedCityId: null,
    blockingNotificationId: blocking,
    nextDecision: { ...decision, isEndTurnBlocking: false },
  },
  { selectedCityId: null },
])("withholds a same-turn city inconsistent with the HUD %j", async (hud) => {
  const { command, bindings } = observer(hud);
  const result = await run(command, ["--json", "--include-ready-city"], bindings);
  expect(result).toMatchObject({
    ok: false,
    observations: [{ ok: false, staleGuard: "error", error: expect.stringMatching(/city/) }],
  });
  expect(result).not.toHaveProperty("observations.0.readyCity");
});

test("bounded JSON reports stale samples separately from failures", async () => {
  const { command, bindings } = observer();
  const result = await run(command, ["--json", "--stale-ms", "0"], bindings);
  expect(result).toMatchObject({
    ok: true,
    observations: [{ staleGuard: "stale-risk", mode: "human-turn-watch" }],
  });
});
test.each([
  ["--json", "--jsonl"],
  ["--json", "--count", "0"],
  ["--count", "-1"],
  ["--port", "4319"],
])("rejects ambiguous collection before observing: %s", async (...args) => {
  const { command, bindings, identify } = observer();
  await expect(run(command, args, bindings)).rejects.toThrow();
  expect(identify).not.toHaveBeenCalled();
});
