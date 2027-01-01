import { Effect } from "effect";
import { expect, test, vi } from "vitest";
import status from "../../../src/commands/game/status";
import { describeSession, type SessionReaders } from "../../../src/session.js";
import { run } from "../../run";

const target = { realm: "game" as const, boot: "active", epoch: 2 };
const endpoint = { host: "127.0.0.1", port: 4318 };
const states = [{ id: "65535", name: "App UI" }];

function fixture(process: SessionReaders["observeGameProcess"], connected: boolean) {
  const observe = vi.fn();
  const observeGameProcess = vi.fn(process);
  const observeSession = vi.fn(() => Effect.succeed({ status: "matched" as const, target }));
  const queryStates = vi.fn(() =>
    connected ? Effect.succeed(states) : Effect.fail({ message: "No Tuner connection." })
  );
  const reader = status(observe, {
    endpoint: () => Effect.succeed(endpoint),
    observeGameProcess,
    observeSession,
  });
  const result = run(reader, ["--session", "--json"], {
    resources: { get: () => ({ queryStates }) },
    clients: {},
  });
  return { result, observe, observeGameProcess, queryStates, observeSession };
}

test("a missing process count cannot suppress Tuner and matched document evidence", async () => {
  const probe = fixture(async () => {
    throw new Error("private host error");
  }, true);
  expect(await probe.result).toEqual({
    ok: true,
    session: {
      process: { status: "unknown" },
      tuner: { status: "observed", ...endpoint, states },
      controller: { status: "matched", target },
    },
  });
  expect(probe.observe).not.toHaveBeenCalled();
  expect(probe.observeSession).toHaveBeenCalledOnce();
});

test.each([
  [{ status: "observed", count: 0 }, true],
  [{ status: "unsupported" }, false],
  [{ status: "unknown" }, false],
] as const)("process %j stays independent of failed discovery", async (process, ok) => {
  const probe = fixture(async () => process, false);
  expect(await probe.result).toEqual({
    ok,
    session: {
      process,
      tuner: { status: "unavailable", reason: "No Tuner connection." },
      controller: { status: "unavailable" },
    },
  });
  expect(probe.observeGameProcess).toHaveBeenCalledOnce();
  expect(probe.queryStates).toHaveBeenCalledOnce();
  expect(probe.observeSession).not.toHaveBeenCalled();
  expect(probe.observe).not.toHaveBeenCalled();
});

test("a loading stage alone cannot establish manual waiting or a viewer", () => {
  const lines = describeSession({
    process: { status: "unsupported" },
    tuner: { status: "observed", ...endpoint, states },
    controller: { status: "matched", target, evidence: { loadingState: "WaitingForUIReady" } },
  });
  expect(lines).toContain("Loading state: WaitingForUIReady");
  expect(lines).toContain("Game active: unknown");
  expect(lines).toContain("Waiting for manual Begin: unknown");
  expect(lines).toContain("Viewer: unknown");
});
