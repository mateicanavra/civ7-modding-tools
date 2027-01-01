import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import { createLaunchGame } from "../src/runtime/adapters/launch.js";

type Execute = Parameters<typeof createLaunchGame>[1];
type Reply = ReturnType<Execute>;
const stopped: Reply = { stdout: "0\n", status: 0, signal: null };

function fixture(probe: Reply, handoff: Reply = { ...stopped, stdout: "" }) {
  const commands: string[][] = [];
  const execute: Execute = (file, args) => {
    commands.push([file, ...args]);
    return commands.length === 1 ? probe : handoff;
  };
  return { launch: createLaunchGame("darwin", execute), commands };
}

test("only an explicit request from stopped hands the fixed game ID to macOS once", async () => {
  const { launch, commands } = fixture(stopped);
  expect(commands).toEqual([]);
  expect(await launch()).toEqual({ status: "requested" });
  expect(commands).toEqual([
    ["/usr/bin/osascript", "-l", "JavaScript", "-e", expect.any(String)],
    ["/usr/bin/open", "steam://rungameid/1295660"],
  ]);
  // Evaluate the actual query against a fake AppKit, without consulting the desktop.
  for (const count of [0, 1, 2]) {
    const seen: string[] = [];
    const actual = runInNewContext(commands[0][4], {
      ObjC: { import: (framework: string) => seen.push(framework) },
      $: {
        NSRunningApplication: {
          runningApplicationsWithBundleIdentifier(id: string) {
            seen.push(id);
            return { count };
          },
        },
      },
    });
    expect(seen).toEqual(["AppKit", "com.2k.civ7"]);
    expect(actual).toBe(count);
  }
});

test.each(["1\n", "2\n"])("a positive running count %j leaves the game alone", async (stdout) => {
  const { launch, commands } = fixture({ ...stopped, stdout });
  expect(await launch()).toEqual({ status: "already-running" });
  expect(commands).toHaveLength(1);
});

test.each([
  { stdout: "" },
  { stdout: "0\n1\n" },
  { stdout: "false" },
  { stdout: "-1" },
  { status: 1 },
  { status: null },
  { error: Error("unavailable") },
  { signal: "SIGTERM" as const },
])("an inconclusive bundle check blocks the handoff (%j)", async (reply) => {
  const { launch, commands } = fixture({ ...stopped, ...reply });
  expect(await launch()).toEqual({ status: "failed" });
  expect(commands).toHaveLength(1);
});

test.each([
  [{ ...stopped, status: 1 }, "failed"],
  [{ ...stopped, error: Error("no handler") }, "failed"],
  [{ ...stopped, status: null }, "unknown"],
  [{ ...stopped, signal: "SIGTERM" as const }, "unknown"],
] as const)(
  "one failed or uncertain handoff stops without fallback (%j)",
  async (reply, status) => {
    const { launch, commands } = fixture(stopped, reply);
    expect(await launch()).toEqual({ status });
    expect(commands).toHaveLength(2);
  }
);

test.each(["linux", "win32"] as const)("unsupported %s performs no host operation", async (os) => {
  const launch = createLaunchGame(os, () => {
    throw new Error("Unexpected host operation");
  });
  expect(await launch()).toEqual({ status: "unsupported" });
});
