import { promises as fs } from "node:fs";
import { zipResources } from "@civ7/plugin-files";
import { beforeEach, describe, expect, test, vi } from "vitest";
import Zip from "../../../src/commands/data/zip";
import { run } from "../../run";

vi.mock("@civ7/plugin-files", () => ({
  findProjectRoot: () => "/project",
  zipResources: vi.fn(async () => ({
    outputPath: "/project/a.zip",
    uncompressedSizeBytes: 0,
    archiveSizeBytes: 0,
  })),
}));

vi.mock("node:fs", () => ({
  existsSync: () => true,
  promises: { readFile: vi.fn() },
}));

describe("zip command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fs.readFile).mockReset();
  });

  test("uses one document for the source, archive and filters", async () => {
    vi.mocked(fs.readFile)
      .mockResolvedValueOnce(
        JSON.stringify({
          inputs: { installDir: "/source-a" },
          profiles: { a: { outputs: { zip: { name: "a.zip" } }, zip: { include: ["Assets/*"] } } },
        })
      )
      .mockResolvedValue('{"outputs":{"baseDir":"wrong"}}');
    await run(Zip, ["a", "--config", "profile.jsonc"]);
    expect(fs.readFile).toHaveBeenCalledTimes(1);
    expect(zipResources).toHaveBeenCalledExactlyOnceWith({
      projectRoot: "/project",
      srcDir: "/source-a",
      out: "/project/.civ7/outputs/archives/a.zip",
      include: ["Assets/*"],
      exclude: [],
      verbose: false,
    });
  });

  test("flags replace both ends of the archive without discarding profile filters", async () => {
    vi.mocked(fs.readFile).mockResolvedValueOnce(
      '{"profiles":{"default":{"zip":{"exclude":["*.png"]}}}}'
    );
    await run(Zip, ["default", "my.zip", "--installDir", "/source", "--verbose"]);
    expect(zipResources).toHaveBeenCalledExactlyOnceWith({
      projectRoot: "/project",
      srcDir: "/source",
      out: "/project/my.zip",
      include: [],
      exclude: ["*.png"],
      verbose: true,
    });
  });
});
