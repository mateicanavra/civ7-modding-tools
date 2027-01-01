import { expect, test, vi } from "vitest";
import launch from "../../../src/commands/game/launch";
import { run } from "../../run";

test.each(["requested", "already-running", "unsupported", "failed", "unknown"] as const)(
  "launch reports %s from the fixed host operation without retry",
  async (status) => {
    const launchGame = vi.fn(async () => ({ status }));
    expect(await run(launch(launchGame), ["--json"])).toEqual({ status });
    expect(launchGame).toHaveBeenCalledExactlyOnceWith();
  }
);

test("a lost launch response cannot justify a second handoff", async () => {
  const launchGame = vi.fn(async () => {
    throw new Error("private host details");
  });
  expect(await run(launch(launchGame))).toEqual({ status: "unknown" });
  expect(launchGame).toHaveBeenCalledExactlyOnceWith();
});

test.each([["--force"], ["--send"], ["--path", "/other"], ["another"]])(
  "launch refuses %s before calling the host",
  async (...args) => {
    const launchGame = vi.fn();
    await expect(run(launch(launchGame), args)).rejects.toThrow();
    expect(launchGame).not.toHaveBeenCalled();
  }
);
