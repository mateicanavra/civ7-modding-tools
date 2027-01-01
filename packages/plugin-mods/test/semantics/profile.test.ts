import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { listMods, resolveModsDir } from "../../src/index.js";

test("lists only immediate mod directories and tolerates an absent directory", ({
  onTestFinished,
}) => {
  const root = mkdtempSync(join(tmpdir(), "civ7-mod-list-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "Mods");
  expect(listMods(dir)).toEqual([]);

  mkdirSync(join(dir, "map", "data"), { recursive: true });
  mkdirSync(join(dir, "civ"));
  writeFileSync(join(dir, "README.md"), "not a mod");
  expect(listMods(dir).sort()).toEqual(["civ", "map"]);
});

function resolveFor(platform: NodeJS.Platform, home?: string, profile?: string) {
  return resolveModsDir({ platform, home, userProfile: profile });
}

test.each([
  [
    "darwin",
    "/Users/example",
    "/other",
    "/Users/example/Library/Application Support/Civilization VII/Mods",
  ],
  ["linux", "/home/example", undefined, "/home/example/.local/share/civ7/Mods"],
  ["linux", "", "/fallback", "/fallback/.local/share/civ7/Mods"],
  [
    "win32",
    "/home/example",
    "C:\\Users\\example",
    "C:\\Users\\example\\Documents\\My Games\\Sid Meier's Civilization VII\\Mods",
  ],
  [
    "win32",
    undefined,
    "\\\\server\\users\\example",
    "\\\\server\\users\\example\\Documents\\My Games\\Sid Meier's Civilization VII\\Mods",
  ],
] as const)("locates %s mods under the supplied profile", (platform, home, profile, modsDir) => {
  expect(resolveFor(platform, home, profile)).toEqual({ platform, modsDir });
});

test.each([
  ["darwin", undefined, undefined],
  ["linux", "", ""],
  ["linux", "relative", "/fallback"],
  ["darwin", undefined, "../wrong"],
  ["win32", "C:\\Users\\example", undefined],
  ["win32", undefined, "C:relative"],
  ["win32", undefined, "\\current-drive"],
] as const)(
  "refuses a %s destination dependent on the working directory",
  (platform, home, profile) => {
    expect(() => resolveFor(platform, home, profile)).toThrow(/Cannot locate Civ7 Mods/);
  }
);

test.each([
  ["darwin", "/selected alias/../Mods"],
  ["linux", "/chosen/Mods"],
  ["win32", "D:\\Selected Mods"],
  ["win32", "\\\\server\\share\\Mods"],
] as const)("preserves an absolute %s override without a profile", (platform, override) => {
  expect(resolveModsDir({ platform, override })).toEqual({ platform, modsDir: override });
});

test.each([
  ["darwin", ""],
  ["linux", "relative"],
  ["win32", "D:relative"],
  ["win32", "\\current-drive"],
] as const)(
  "refuses a supplied invalid %s override before profile fallback",
  (platform, override) => {
    expect(() =>
      resolveModsDir({ platform, override, home: "/valid", userProfile: "C:\\valid" })
    ).toThrow("CIV7_MODS_DIR");
  }
);
