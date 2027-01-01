import { zipResources } from "@civ7/plugin-files";
import { Effect, type FileSystem } from "effect";
import { beforeEach, describe, expect, test, vi } from "vitest";
import zip from "../../../src/commands/data/zip";
import { run } from "../../run";
import { nativePath as path, withFiles } from "../../xml";

const projectRoot = path.resolve("sample project");

vi.mock("@civ7/plugin-files", () => ({
  findProjectRoot: () => projectRoot,
  zipResources: vi.fn(async ({ out }: { out: string }) => ({
    outputPath: out,
    uncompressedSizeBytes: 0,
    archiveSizeBytes: 0,
  })),
}));

const readFile = vi.fn<FileSystem.FileSystem["readFileString"]>();
const Zip = zip(
  withFiles(() => ({ readFileString: readFile, exists: () => Effect.succeed(true) }))
);

describe("zip command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readFile.mockReset();
  });

  test("uses one document for the source, archive and filters", async () => {
    readFile
      .mockReturnValueOnce(
        Effect.succeed(
          JSON.stringify({
            inputs: { installDir: "source A" },
            profiles: {
              a: { outputs: { zip: { name: "a.zip" } }, zip: { include: ["Assets/*"] } },
            },
          })
        )
      )
      .mockReturnValue(Effect.succeed('{"outputs":{"baseDir":"wrong"}}'));
    await run(Zip, ["a", "--config", "profile.jsonc"]);
    expect(readFile).toHaveBeenCalledTimes(1);
    expect(zipResources).toHaveBeenCalledExactlyOnceWith({
      projectRoot,
      srcDir: path.resolve("source A"),
      out: path.join(projectRoot, ".civ7", "outputs", "archives", "a.zip"),
      include: ["Assets/*"],
      exclude: [],
      verbose: false,
    });
  });

  test("flags replace both ends of the archive without discarding profile filters", async () => {
    readFile.mockReturnValueOnce(
      Effect.succeed('{"profiles":{"default":{"zip":{"exclude":["*.png"]}}}}')
    );
    const srcDir = path.resolve("custom source");
    await run(Zip, ["default", "my.zip", "--installDir", srcDir, "--verbose"]);
    expect(zipResources).toHaveBeenCalledExactlyOnceWith({
      projectRoot,
      srcDir,
      out: path.join(projectRoot, "my.zip"),
      include: [],
      exclude: ["*.png"],
      verbose: true,
    });
  });
});
