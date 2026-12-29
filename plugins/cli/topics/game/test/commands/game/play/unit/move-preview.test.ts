import { Effect } from "effect";
import { expect, test, vi } from "vitest";
import movePreview from "../../../../../src/commands/game/play/unit/move-preview";
import type { Invocation } from "../../../../../src/services";
import { run } from "../../../../run";

const unitId = { owner: 2, id: 7, type: 26 };
const unit = ["--unit-id", JSON.stringify(unitId)];
const destination = ["--destination", "0,5"];

function fixture() {
  const invocation: Invocation = {
    actor: "fixture",
    playerId: 2,
    target: { realm: "game", boot: "fixture", epoch: 5 },
    permissions: ["read"],
  };
  const identify = vi.fn(() => Effect.succeed({ invocation, observedTurn: 17 }));
  const previewPath = vi.fn(({ requestId }: { requestId: string }) =>
    Effect.succeed({ requestId, status: "refused", reason: "permission-denied" })
  );
  const withInvocation = vi.fn(() => ({ planning: { previewPath } }));
  const tuner = {};
  const bindings = { resources: { get: () => tuner }, clients: { play: { withInvocation } } };
  return { invocation, identify, previewPath, withInvocation, tuner, bindings };
}

test("passes the complete ID and destination to Play and preserves its refusal", async () => {
  const { invocation, identify, previewPath, withInvocation, tuner, bindings } = fixture();
  const result = await run(movePreview(identify), [...unit, ...destination, "--json"], bindings);
  expect(identify).toHaveBeenCalledExactlyOnceWith(tuner, "read");
  expect(withInvocation).toHaveBeenCalledExactlyOnceWith({ invocation });
  expect(previewPath).toHaveBeenCalledExactlyOnceWith({
    requestId: expect.any(String),
    unitId,
    destination: { x: 0, y: 5 },
  });
  expect(result).toEqual({
    requestId: previewPath.mock.calls[0][0].requestId,
    status: "refused",
    reason: "permission-denied",
  });
});

async function rejectBeforeIdentification(argv: string[]) {
  const { identify, bindings } = fixture();
  await expect(run(movePreview(identify), argv, bindings)).rejects.toThrow();
  expect(identify).not.toHaveBeenCalled();
}

test("requires both the unit and destination", async () => {
  await rejectBeforeIdentification(unit);
  await rejectBeforeIdentification(destination);
});

test.each([
  "invalid",
  '{"owner":2,"id":7}',
  JSON.stringify({ ...unitId, type: -1 }),
  JSON.stringify({ ...unitId, type: 2147483648 }),
  JSON.stringify({ ...unitId, type: 1.5 }),
  JSON.stringify({ ...unitId, owner: 1025 }),
  JSON.stringify({ ...unitId, id: -1 }),
  JSON.stringify({ ...unitId, id: "7" }),
  JSON.stringify({ ...unitId, x: 0 }),
])("rejects invalid unit ID %s", async (value) => {
  await rejectBeforeIdentification(["--unit-id", value, ...destination]);
});

test.each(["1", "1,", "1,2,3", "0, 5", "0,-1", "1e2,0", "0,1.5", "2147483647,0", "0,2147483647"])(
  "rejects invalid destination %s",
  async (value) => {
    await rejectBeforeIdentification([...unit, "--destination", value]);
  }
);

test.each([
  "--send",
  "--force",
  "--compact",
  "--origin=0,0",
  "--player-id=2",
  "--include-hidden",
  "--max-plots=1",
])("rejects %s", async (flag) => {
  await rejectBeforeIdentification([...unit, ...destination, flag]);
});
