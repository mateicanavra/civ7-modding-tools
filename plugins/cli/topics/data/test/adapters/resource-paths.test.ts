import { homedir } from "node:os";
import { findProjectRoot } from "@civ7/plugin-files";
import * as NodePath from "@effect/platform-node/NodePath";
import { Effect, type FileSystem, PlatformError } from "effect";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { loadResourcePaths as select } from "../../src/resource-paths";
import { nativePath as path, withFiles } from "../xml";

const projectRoot = path.resolve("sample project");

vi.mock("@civ7/plugin-files", () => ({
  findProjectRoot: vi.fn(() => projectRoot),
}));
const readFile = vi.fn<FileSystem.FileSystem["readFileString"]>();
const loadResourcePaths = (options: Parameters<typeof select>[0], paths = NodePath.layer) =>
  select(options).pipe(
    Effect.provide(withFiles(() => ({ readFileString: readFile }), paths)),
    Effect.runPromise
  );
const missing = Effect.fail(
  PlatformError.systemError({
    _tag: "NotFound",
    module: "FileSystem",
    method: "readFileString",
    description: "missing",
  })
);

describe("resource paths", () => {
  beforeEach(() => {
    readFile.mockReset();
  });

  test("one selected profile supplies paths for the entire command", async () => {
    readFile
      .mockReturnValueOnce(
        Effect.succeed(
          JSON.stringify({
            inputs: { installDir: "~/sample" },
            outputs: { baseDir: "out", graph: { dir: "graphs" } },
            profiles: { demo: { outputs: { unzip: { dir: "xml" }, zip: { name: "demo.zip" } } } },
          })
        )
      )
      .mockReturnValue(Effect.succeed('{"outputs":{"baseDir":"other"}}'));
    const paths = await loadResourcePaths({ profile: "demo", config: "custom.config.jsonc" });
    expect(paths.installDir).toBe(path.join(homedir(), "sample"));
    expect(paths.resources()).toBe(path.join(projectRoot, "out", "xml"));
    expect(paths.extraction()).toBe(path.join(projectRoot, "out", "xml"));
    expect(paths.graph("Some seed")).toBe(path.join(projectRoot, "out", "graphs", "Some_seed"));
    expect(paths.archive()).toBe(path.join(projectRoot, "out", "archives", "demo.zip"));
    expect(paths.resources("explicit-root")).toBe(path.join(projectRoot, "explicit-root"));
    expect(paths.archive("explicit.zip")).toBe(path.join(projectRoot, "explicit.zip"));
    expect(paths.graph("Some seed", "explicit-graph")).toBe(
      path.join(projectRoot, "explicit-graph")
    );
    const absolute = path.resolve("absolute");
    expect(paths.projectPath(absolute)).toBe(absolute);
    expect(readFile).toHaveBeenCalledExactlyOnceWith(path.resolve("custom.config.jsonc"));
  });

  test("Windows profile paths and overrides honor project, drive and share roots", async () => {
    vi.mocked(findProjectRoot).mockReturnValueOnce("C:\\Civ Projects\\Demo");
    readFile.mockReturnValueOnce(
      Effect.succeed(
        JSON.stringify({
          inputs: { installDir: "D:/Games/Civ VII" },
          profiles: {
            demo: {
              outputs: { baseDir: "build/maps", unzip: { dir: "XML" }, zip: { name: "demo.zip" } },
            },
          },
        })
      )
    );
    const paths = await loadResourcePaths(
      { profile: "demo", config: "C:/Settings/custom.jsonc" },
      NodePath.layerWin32
    );
    expect(readFile).toHaveBeenCalledExactlyOnceWith("C:\\Settings\\custom.jsonc");
    expect(paths.installDir).toBe("D:\\Games\\Civ VII");
    expect(paths.resources()).toBe("C:\\Civ Projects\\Demo\\build\\maps\\XML");
    expect(paths.extraction()).toBe(paths.resources());
    expect(paths.archive()).toBe("C:\\Civ Projects\\Demo\\build\\maps\\archives\\demo.zip");
    expect(paths.graph("Some seed")).toBe("C:\\Civ Projects\\Demo\\build\\maps\\graph\\Some_seed");
    expect(paths.archive("custom/other.zip")).toBe("C:\\Civ Projects\\Demo\\custom\\other.zip");
    expect(paths.extraction("E:/Unpacked XML")).toBe("E:\\Unpacked XML");
    expect(paths.resources("\\\\server\\share\\XML")).toBe("\\\\server\\share\\XML");
    expect(paths.graph("Some seed", "reports/map")).toBe("C:\\Civ Projects\\Demo\\reports\\map");
  });

  test("prefers a local config, falling back to the project only when absent", async () => {
    readFile
      .mockReturnValueOnce(Effect.succeed('{"outputs":{"baseDir":"local"}}'))
      .mockReturnValueOnce(missing)
      .mockReturnValueOnce(Effect.succeed('{"outputs":{"baseDir":"root"}}'))
      .mockReturnValue(missing);
    expect((await loadResourcePaths({})).resources()).toBe(
      path.join(projectRoot, "local", "resources")
    );
    expect((await loadResourcePaths({})).resources()).toBe(
      path.join(projectRoot, "root", "resources")
    );
    const defaults = await loadResourcePaths({});
    expect(defaults.resources()).toBe(path.join(projectRoot, ".civ7", "outputs", "resources"));
    expect(defaults.extraction()).toBe(path.join(projectRoot, ".civ7", "outputs", "extracted"));
    expect(readFile).toHaveBeenNthCalledWith(1, path.resolve("civ.config.jsonc"));
    expect(readFile).toHaveBeenNthCalledWith(3, path.join(projectRoot, "civ.config.jsonc"));
  });

  test("an explicit missing config or an unreadable default cannot silently change the destination", async () => {
    readFile.mockReturnValueOnce(missing).mockReturnValueOnce(
      Effect.fail(
        PlatformError.systemError({
          _tag: "PermissionDenied",
          module: "FileSystem",
          method: "readFileString",
          description: "denied",
        })
      )
    );
    await expect(loadResourcePaths({ config: "absent.jsonc" })).rejects.toThrow("missing");
    await expect(loadResourcePaths({})).rejects.toThrow("denied");
    expect(readFile).toHaveBeenCalledTimes(2);
  });
});
