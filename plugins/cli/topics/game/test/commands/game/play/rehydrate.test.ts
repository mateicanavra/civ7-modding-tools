import { Effect } from "effect";
import { expect, test, vi } from "vitest";
import rehydrate from "../../../../src/commands/game/play/rehydrate";
import type { Invocation } from "../../../../src/services";
import { run } from "../../../run";

const unitId = { owner: 0, id: 101, type: 1 };
function session(firstReadyUnitId: typeof unitId | null = unitId) {
  const actor: Invocation = {
    actor: "fixture",
    playerId: 0,
    target: { realm: "game", boot: "new", epoch: 5 },
    permissions: ["read"],
  };
  const hud = { firstReadyUnitId, turn: 42, turnDate: "100 BC", playerId: 0, nextDecision: null };
  const current = () => Effect.succeed({ status: "confirmed", value: hud });
  const ready = vi.fn(() =>
    Effect.succeed({ status: "confirmed", value: { unitId, turn: 42, playerId: 0 } })
  );
  const withInvocation = () => ({ notifications: { current }, unit: { ready } });
  const bindings = { clients: { play: { withInvocation } }, resources: { get: () => ({}) } };
  const command = rehydrate(() => Effect.succeed({ invocation: actor, observedTurn: 42 }));
  return { run: (argv: string[]) => run(command, argv, bindings), ready };
}

test("restores live observations, not a stale target, after replacement", async () => {
  const s = session();
  const result = await s.run([
    "--expected-turn",
    "42",
    "--expected-date",
    "100 BC",
    "--expected-boot",
    "old",
    "--expected-epoch",
    "4",
    "--expected-ready-unit",
    JSON.stringify({ ...unitId, id: 99 }),
  ]);
  expect(result).toMatchObject({
    ok: true,
    snapshot: {
      target: { boot: "new", epoch: 5 },
      continuity: {
        status: "mismatch",
        checks: [
          { matches: true },
          { matches: true },
          { matches: false },
          { matches: false },
          { matches: false },
        ],
      },
    },
  });
  expect(s.ready).toHaveBeenCalledWith(expect.objectContaining({ unitId }));
});
test("does not request an expected unit absent from the current observations", async () => {
  const s = session(null);
  expect(await s.run(["--expected-ready-unit", JSON.stringify(unitId)])).toMatchObject({
    ok: true,
    snapshot: { readyUnit: null, continuity: { status: "mismatch" } },
  });
  expect(s.ready).not.toHaveBeenCalled();
});
test("honors skipped unit evidence and distinguishes an unchecked snapshot from a match", async () => {
  const s = session();
  expect(await s.run(["--skip-ready-unit"])).toMatchObject({
    ok: true,
    snapshot: { readyUnit: null, continuity: { status: "unchecked" } },
  });
  expect(
    await s.run(["--expected-ready-unit", JSON.stringify(unitId), "--skip-ready-unit"])
  ).toMatchObject({ ok: true, snapshot: { continuity: { status: "matches" } } });
  expect(s.ready).not.toHaveBeenCalled();
});
