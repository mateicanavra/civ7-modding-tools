import { Data, Effect } from "effect";
import { expect, test, vi } from "vitest";
import grid from "../../../../src/commands/game/map/grid";
import type { Invocation } from "../../../../src/services";
import { run } from "../../../run";

function fixture() {
  const invocation: Invocation = {
    actor: "fixture",
    playerId: 2,
    target: { realm: "game", boot: "fixture", epoch: 5 },
    permissions: ["read"],
  };
  const identify = vi.fn(() => Effect.succeed({ invocation, observedTurn: 17 }));
  const read = vi.fn(({ requestId }: { requestId: string }) =>
    Effect.succeed({ requestId, status: "refused", reason: "permission-denied" })
  );
  const withInvocation = vi.fn(() => ({ map: { grid: read } }));
  const tuner = {};
  const bindings = { resources: { get: () => tuner }, clients: { play: { withInvocation } } };
  return { invocation, identify, read, withInvocation, tuner, bindings };
}

test("one plot and a full rectangle each reach Play once with a fresh request ID", async () => {
  const { invocation, identify, read, withInvocation, tuner, bindings } = fixture();
  const command = grid(identify);
  for (const [input, bounds] of [
    ["1,5,1,1", { x: 1, y: 5, width: 1, height: 1 }],
    ["0,0,32,16", { x: 0, y: 0, width: 32, height: 16 }],
  ] as const) {
    const result = await run(command, ["--bounds", input, "--json"], bindings);
    expect(identify).toHaveBeenLastCalledWith(tuner, "read");
    expect(withInvocation).toHaveBeenLastCalledWith({ invocation });
    expect(read).toHaveBeenLastCalledWith({ requestId: expect.any(String), bounds });
    expect(result).toEqual({
      requestId: read.mock.calls.at(-1)?.[0].requestId,
      status: "refused",
      reason: "permission-denied",
    });
  }
  expect(read).toHaveBeenCalledTimes(2);
  expect(new Set(read.mock.calls.map(([input]) => input.requestId)).size).toBe(2);
});

test("identification failure stops before a grid read", async () => {
  class NoPlayer extends Data.TaggedError("NoPlayer") {
    override readonly message = "No local player";
  }
  const { bindings, withInvocation } = fixture();
  const command = grid(() => Effect.fail(new NoPlayer()));
  expect(await run(command, ["--bounds", "1,5,1,1"], bindings)).toEqual({
    source: "cli",
    status: "not-dispatched",
    reason: "No local player",
  });
  expect(withInvocation).not.toHaveBeenCalled();
});

test.each([
  "",
  "1,5,1,1",
  "--bounds 1,5",
  "--bounds 1,5,0,1",
  "--bounds 1,5,27,19",
  "--bounds 2147483647,5,1,1",
  "--bounds 1,5,1,1 --player-id=2",
  "--bounds 1,5,1,1 --include-hidden",
  "--bounds 1,5,1,1 --fields=terrain",
  "--bounds 1,5,1,1 --max-plots=1",
  "--bounds 1,5,1,1 --reveal",
])("rejects '%s' before identification", async (args) => {
  const { identify, bindings } = fixture();
  await expect(run(grid(identify), args ? args.split(" ") : [], bindings)).rejects.toThrow();
  expect(identify).not.toHaveBeenCalled();
});
