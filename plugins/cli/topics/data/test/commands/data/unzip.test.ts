import { promises as fs } from "node:fs";
import { unzipResources } from "@civ7/plugin-files";
import { beforeEach, describe, expect, test, vi } from "vitest";
import Unzip from "../../../src/commands/data/unzip";
import { run } from "../../run";

vi.mock("@civ7/plugin-files", () => ({
  findProjectRoot: () => "/project",
  unzipResources: vi.fn(async () => ({
    outputPath: "/out",
    uncompressedSizeBytes: 0,
    archiveSizeBytes: 0,
  })),
}));
vi.mock("node:fs", () => ({ promises: { readFile: vi.fn() } }));

describe("unzip command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fs.readFile).mockReset();
  });

  test("uses one document for the input and the directory that will be replaced", async () => {
    vi.mocked(fs.readFile)
      .mockResolvedValueOnce('{"outputs":{"baseDir":"a","zip":{"name":"a.zip"}}}')
      .mockResolvedValue('{"outputs":{"baseDir":"b"}}');
    await run(Unzip, ["default"]);
    expect(fs.readFile).toHaveBeenCalledTimes(1);
    expect(unzipResources).toHaveBeenCalledExactlyOnceWith({
      projectRoot: "/project",
      zip: "/project/a/archives/a.zip",
      dest: "/project/a/extracted",
    });
  });

  test("explicit input and destination win together", async () => {
    vi.mocked(fs.readFile).mockResolvedValueOnce("{}");
    await run(Unzip, ["default", "other.zip", "custom"]);
    expect(unzipResources).toHaveBeenCalledExactlyOnceWith({
      projectRoot: "/project",
      zip: "/project/other.zip",
      dest: "/project/custom",
    });
  });

  test("a malformed destination stops before extraction", async () => {
    vi.mocked(fs.readFile).mockResolvedValueOnce('{"outputs":{"unzip":{"dir":false}}}');
    await expect(run(Unzip, ["default", "--config", "broken.jsonc"])).rejects.toThrow(
      /broken\.jsonc:.*outputs\/unzip\/dir/
    );
    expect(unzipResources).not.toHaveBeenCalled();
  });
});
