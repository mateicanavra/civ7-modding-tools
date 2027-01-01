import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import { createGameProcessObserver } from "../src/runtime/adapters/game-process.js";

test("a passive read takes one fresh local bundle count and no other action", async () => {
  const calls: string[][] = [];
  const counts = [0, 2, 1, 0];
  const observe = createGameProcessObserver("darwin", async (file, args) => {
    calls.push([file, ...args]);
    // Evaluate the actual query against a fake AppKit, without consulting the desktop.
    const seen: string[] = [];
    const count = runInNewContext(args[3], {
      ObjC: { import: (framework: string) => seen.push(framework) },
      $: {
        NSRunningApplication: {
          runningApplicationsWithBundleIdentifier(id: string) {
            seen.push(id);
            return { count: counts[calls.length - 1] };
          },
        },
      },
    });
    expect(seen).toEqual(["AppKit", "com.2k.civ7"]);
    return String(count) + "\n";
  });
  expect(calls).toEqual([]);
  for (const [index, count] of counts.entries()) {
    expect(await observe()).toEqual({ status: "observed", count });
    expect(calls).toHaveLength(index + 1);
    expect(calls[index]).toEqual([
      "/usr/bin/osascript",
      "-l",
      "JavaScript",
      "-e",
      expect.any(String),
    ]);
  }
});

test.each(["", " ", "0\n1\n", "false", "-1", "1.1", "00", "1e3", "9007199254740992"])(
  "malformed or unsafe count %j stays unknown",
  async (output) => {
    const observe = createGameProcessObserver("darwin", async () => output);
    expect(await observe()).toEqual({ status: "unknown" });
  }
);

test("an unavailable host probe loses only the count and is never retried", async () => {
  let attempts = 0;
  const observe = createGameProcessObserver("darwin", async () => {
    attempts++;
    throw new Error("private host diagnostics");
  });
  expect(await observe()).toEqual({ status: "unknown" });
  expect(attempts).toBe(1);
});

test.each(["linux", "win32"] as const)("never query an unsupported %s host", async (platform) => {
  const observe = createGameProcessObserver(platform, async () => {
    throw new Error("Unexpected query");
  });
  expect(await observe()).toEqual({ status: "unsupported" });
});
