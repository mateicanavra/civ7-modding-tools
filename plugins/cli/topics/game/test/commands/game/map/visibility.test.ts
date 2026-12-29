import { Data, Effect } from "effect";
import { expect, test, vi } from "vitest";
import visibility from "../../../../src/commands/game/map/visibility";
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
  const withInvocation = vi.fn(() => ({ map: { visibility: read } }));
  const tuner = {};
  const bindings = { resources: { get: () => tuner }, clients: { play: { withInvocation } } };
  return { invocation, identify, read, withInvocation, tuner, bindings };
}

test("passes only the requested rectangle and a fresh request ID to the bound player", async () => {
  const { invocation, identify, read, withInvocation, tuner, bindings } = fixture();
  const result = await run(visibility(identify), ["--bounds", "1,0,32,16", "--json"], bindings);
  expect(identify).toHaveBeenCalledWith(tuner, "read");
  expect(withInvocation).toHaveBeenCalledWith({ invocation });
  expect(read).toHaveBeenCalledExactlyOnceWith({
    requestId: expect.any(String),
    bounds: { x: 1, y: 0, width: 32, height: 16 },
  });
  expect(result).toEqual({
    requestId: read.mock.calls[0][0].requestId,
    status: "refused",
    reason: "permission-denied",
  });
});

test("a missing local player stops the request before Play", async () => {
  class NoPlayer extends Data.TaggedError("NoPlayer") {
    override readonly message = "No local player";
  }
  const { withInvocation, bindings } = fixture();
  const command = visibility(() => Effect.fail(new NoPlayer()));
  expect(await run(command, ["--bounds", "0,0,1,1"], bindings)).toEqual({
    source: "cli",
    status: "not-dispatched",
    reason: "No local player",
  });
  expect(withInvocation).not.toHaveBeenCalled();
});

test.each([
  "0,0,1",
  "0,0,1,1,2",
  "0,,1,1",
  "0,0,0,1",
  "0,0,1,0",
  "0,-1,1,1",
  "1e2,0,1,1",
  "0x1,0,1,1",
  "0,0,1.5,1",
  "1, 0,1,1",
  "0,0,27,19",
  "2147483647,0,1,1",
  "0,2147483646,1,2",
  "2147483648,0,1,1",
  "0,9007199254740993,1,1",
])("rejects invalid bounds %s before identification", async (value) => {
  const { identify, bindings } = fixture();
  await expect(run(visibility(identify), ["--bounds", value], bindings)).rejects.toThrow();
  expect(identify).not.toHaveBeenCalled();
});

test.each([
  "--player-id=0",
  "--include-hidden",
  "--grid",
  "--max-plots=1",
  "--explore",
  "--reveal",
  "--disposable",
  "--fields=terrain",
])("rejects %s before identification", async (flag) => {
  const { identify, bindings } = fixture();
  await expect(
    run(visibility(identify), ["--bounds", "0,0,1,1", flag], bindings)
  ).rejects.toThrow();
  expect(identify).not.toHaveBeenCalled();
});
