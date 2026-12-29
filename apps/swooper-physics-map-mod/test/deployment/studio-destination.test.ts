import { expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { studioModsDirectory } from "../../src/deploy.js";

test("Studio deploy requires the selected absolute installation and never falls back to a profile", () => {
  const directory = join(tmpdir(), "fixture-mods");
  expect(studioModsDirectory(directory)).toBe(directory);
  expect(() => studioModsDirectory(undefined)).toThrow("SWOOPER_STUDIO_DEPLOY_MODS_DIR");
  expect(() => studioModsDirectory("relative")).toThrow("SWOOPER_STUDIO_DEPLOY_MODS_DIR");
});
