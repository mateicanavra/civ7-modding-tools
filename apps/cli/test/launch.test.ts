import { expect, test } from "vitest";
import { createGameProcessObserver } from "../src/runtime/adapters/game-process.js";
import { createLaunchGame } from "../src/runtime/adapters/launch.js";

type Reply = ReturnType<Parameters<typeof createLaunchGame>[1]>;
const accepted: Reply = { stdout: "", status: 0, signal: null };

function fixture(count: string, handoff: Reply = accepted) {
  const commands: string[] = [];
  const observe = createGameProcessObserver("darwin", async (file) => {
    commands.push(file);
    return count;
  });
  const launch = createLaunchGame(observe, (file, args) => {
    commands.push(file, ...args);
    return handoff;
  });
  return { launch, commands };
}

test("only an explicit request from stopped hands the fixed game ID to macOS once", async () => {
  const { launch, commands } = fixture("0\n");
  expect(commands).toEqual([]);
  expect(await launch()).toEqual({ status: "requested" });
  expect(commands).toEqual(["/usr/bin/osascript", "/usr/bin/open", "steam://rungameid/1295660"]);
});

test.each(["1\n", "2\n"])("a positive running count %j leaves the game alone", async (stdout) => {
  const { launch, commands } = fixture(stdout);
  expect(await launch()).toEqual({ status: "already-running" });
  expect(commands).toEqual(["/usr/bin/osascript"]);
});

test.each(["", "0\n1\n", "false", "-1", "9007199254740992"])(
  "an inconclusive bundle count %j blocks the handoff",
  async (count) => {
    const { launch, commands } = fixture(count);
    expect(await launch()).toEqual({ status: "failed" });
    expect(commands).toEqual(["/usr/bin/osascript"]);
  }
);

test.each([
  [{ ...accepted, status: 1 }, "failed"],
  [{ ...accepted, error: Error("no handler") }, "failed"],
  [{ ...accepted, status: null }, "unknown"],
  [{ ...accepted, signal: "SIGTERM" as const }, "unknown"],
] as const)(
  "one failed or uncertain handoff stops without fallback (%j)",
  async (reply, status) => {
    const { launch, commands } = fixture("0", reply);
    expect(await launch()).toEqual({ status });
    expect(commands).toEqual(["/usr/bin/osascript", "/usr/bin/open", "steam://rungameid/1295660"]);
  }
);

test.each(["linux", "win32"] as const)("unsupported %s performs no host operation", async (os) => {
  const unexpected = () => {
    throw new Error("Unexpected host operation");
  };
  const launch = createLaunchGame(createGameProcessObserver(os, unexpected), unexpected);
  expect(await launch()).toEqual({ status: "unsupported" });
});
