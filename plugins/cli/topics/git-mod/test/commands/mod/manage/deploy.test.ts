import * as mods from "@civ7/plugin-mods";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { run } from "../../../run";

vi.mock("@civ7/plugin-mods", () => ({
  deployMod: vi.fn((opts: any) => ({
    targetDir: `${opts.modsDir}/${opts.modId}`,
    modsDir: opts.modsDir,
    filesCopied: 1,
  })),
  resolveModsDir: vi.fn(() => ({ modsDir: "/Mods", platform: "darwin" })),
}));

vi.mock("node:fs", async () => {
  const actual = await vi.importActual<any>("node:fs");
  return {
    ...actual,
    existsSync: vi.fn(() => true),
  };
});

import { deployMod, resolveModsDir } from "@civ7/plugin-mods";
import ModManageDeploy from "../../../../src/commands/mod/manage/deploy";

describe("mod manage deploy command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("HOME", "/test-home");
    vi.stubEnv("USERPROFILE", "/test-profile");
  });
  afterEach(() => vi.unstubAllEnvs());

  test("uses an explicit destination without discovering a profile", async () => {
    await run(ModManageDeploy(mods), ["--input", "./dist", "--id", "my_mod", "--dir", "./out"]);
    expect(resolveModsDir).not.toHaveBeenCalled();
    expect(deployMod).toHaveBeenCalledWith(expect.objectContaining({ modsDir: "./out" }));
  });

  test("does not collapse parent traversal through a build link", async () => {
    await run(ModManageDeploy(mods), [
      "--input",
      "link/../dist",
      "--id",
      "my_mod",
      "--dir",
      "./out",
    ]);
    expect(deployMod).toHaveBeenCalledWith(expect.objectContaining({ inputDir: "link/../dist" }));
  });

  test("calls deployMod with the requested paths", async () => {
    await run(ModManageDeploy(mods), ["--input", "./dist", "--id", "my_mod"]);
    expect(resolveModsDir).toHaveBeenCalledWith({
      platform: process.platform,
      home: "/test-home",
      userProfile: "/test-profile",
    });
    expect(deployMod).toHaveBeenCalledWith({
      inputDir: expect.stringContaining("/dist"),
      modId: "my_mod",
      modsDir: "/Mods",
    });
  });
});
