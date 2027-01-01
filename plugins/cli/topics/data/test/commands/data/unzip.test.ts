import { unzipResources } from "@civ7/plugin-files";
import { Effect, type FileSystem } from "effect";
import { beforeEach, describe, expect, test, vi } from "vitest";
import unzip from "../../../src/commands/data/unzip";
import { run } from "../../run";
import { nativePath as path, withFiles } from "../../xml";

const projectRoot = path.resolve("sample project");

vi.mock("@civ7/plugin-files", () => ({
  findProjectRoot: () => projectRoot,
  unzipResources: vi.fn(async ({ dest }: { dest: string }) => ({
    outputPath: dest,
    uncompressedSizeBytes: 0,
    archiveSizeBytes: 0,
  })),
}));
const readFile = vi.fn<FileSystem.FileSystem["readFileString"]>();
const Unzip = unzip(withFiles(() => ({ readFileString: readFile })));

describe("unzip command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readFile.mockReset();
  });

  test("uses one document for the input and the directory that will be replaced", async () => {
    readFile
      .mockReturnValueOnce(Effect.succeed('{"outputs":{"baseDir":"a","zip":{"name":"a.zip"}}}'))
      .mockReturnValue(Effect.succeed('{"outputs":{"baseDir":"b"}}'));
    await run(Unzip, ["default"]);
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(unzipResources).toHaveBeenCalledExactlyOnceWith({
      projectRoot,
      zip: path.join(projectRoot, "a", "archives", "a.zip"),
      dest: path.join(projectRoot, "a", "extracted"),
    });
  });

  test("explicit input and destination win together", async () => {
    readFile.mockReturnValueOnce(Effect.succeed("{}"));
    await run(Unzip, ["default", "other.zip", "custom"]);
    expect(unzipResources).toHaveBeenCalledExactlyOnceWith({
      projectRoot,
      zip: path.join(projectRoot, "other.zip"),
      dest: path.join(projectRoot, "custom"),
    });
  });

  test("a malformed destination stops before extraction", async () => {
    readFile.mockReturnValueOnce(Effect.succeed('{"outputs":{"unzip":{"dir":false}}}'));
    await expect(run(Unzip, ["default", "--config", "broken.jsonc"])).rejects.toThrow(
      /broken\.jsonc:.*outputs\/unzip\/dir/
    );
    expect(unzipResources).not.toHaveBeenCalled();
  });
});
