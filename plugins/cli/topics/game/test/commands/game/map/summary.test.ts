import { Data, Effect } from "effect";
import { expect, test, vi } from "vitest";
import summary from "../../../../src/commands/game/map/summary";
import type { Invocation } from "../../../../src/services";
import { run } from "../../../run";

const invocation: Invocation = {
  actor: "fixture",
  playerId: 7,
  target: { realm: "game", boot: "fixture", epoch: 5 },
  permissions: ["read"],
};

test("an unverified target stops before Play without guessing the loading state", async () => {
  class NoTarget extends Data.TaggedError("NoTarget") {
    override readonly message = "No verified game target.";
  }
  const identify = () => Effect.fail(new NoTarget());
  const withInvocation = vi.fn();
  const result = await run(summary(identify), ["--json"], {
    resources: { get: () => ({}) },
    clients: { play: { withInvocation } },
  });
  expect(withInvocation).not.toHaveBeenCalled();
  expect(result).toEqual({
    source: "cli",
    status: "not-dispatched",
    reason: "No verified game target.",
  });
});

test("summary binds the verified player and preserves the owner's refusal", async () => {
  const identify = vi.fn(() => Effect.succeed({ invocation, observedTurn: 17 }));
  const read = vi.fn(({ requestId }: { requestId: string }) =>
    Effect.succeed({ requestId, status: "refused", reason: "permission-denied" })
  );
  const withInvocation = vi.fn(() => ({ map: { summary: read } }));
  const tuner = {};
  const result = await run(summary(identify), ["--json"], {
    resources: { get: () => tuner },
    clients: { play: { withInvocation } },
  });
  expect(identify).toHaveBeenCalledExactlyOnceWith(tuner, "read");
  expect(withInvocation).toHaveBeenCalledExactlyOnceWith({ invocation });
  expect(read).toHaveBeenCalledExactlyOnceWith({ requestId: expect.any(String) });
  expect(result).toEqual({
    requestId: read.mock.calls[0][0].requestId,
    status: "refused",
    reason: "permission-denied",
  });
});

test.each([
  "--host=localhost",
  "--player-id=7",
  "--fields=seed",
  "--bounds=0,0,1,1",
  "--wait",
  "--restart",
])("summary rejects %s before identifying a player", async (flag) => {
  const identify = vi.fn(() => Effect.succeed({ invocation, observedTurn: 17 }));
  const get = vi.fn();
  await expect(
    run(summary(identify), [flag], { resources: { get }, clients: {} })
  ).rejects.toThrow();
  expect(get).not.toHaveBeenCalled();
  expect(identify).not.toHaveBeenCalled();
});
