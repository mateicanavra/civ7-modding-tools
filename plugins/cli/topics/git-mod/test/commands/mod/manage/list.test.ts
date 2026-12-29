import * as mods from "@civ7/plugin-mods";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { run } from "../../../run";

vi.mock("@civ7/plugin-mods", () => ({
  listMods: vi.fn(() => ["A", "B"]),
  resolveModsDir: vi.fn(() => ({ modsDir: "/Mods", platform: "darwin" })),
}));

import { listMods, resolveModsDir } from "@civ7/plugin-mods";
import ModManageList from "../../../../src/commands/mod/manage/list";

describe("mod manage list command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("HOME", "/test-home");
    vi.stubEnv("USERPROFILE", "/test-profile");
  });
  afterEach(() => vi.unstubAllEnvs());

  test("lists mods from default dir", async () => {
    await run(ModManageList(mods), []);
    expect(resolveModsDir).toHaveBeenCalledWith({
      platform: process.platform,
      home: "/test-home",
      userProfile: "/test-profile",
    });
    expect(listMods).toHaveBeenCalledWith("/Mods");
  });

  test("an explicit directory bypasses OS directory resolution", async () => {
    await run(ModManageList(mods), ["--dir", "/example/Mods"]);
    expect(resolveModsDir).not.toHaveBeenCalled();
    expect(listMods).toHaveBeenCalledWith("/example/Mods");
  });
});
