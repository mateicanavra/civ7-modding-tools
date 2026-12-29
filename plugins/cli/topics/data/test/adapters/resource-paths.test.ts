import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import * as path from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { loadResourcePaths } from "../../src/resource-paths";

vi.mock("@civ7/plugin-files", () => ({
  findProjectRoot: () => "/project",
}));
vi.mock("node:fs", () => ({
  promises: { readFile: vi.fn() },
}));

const readFile = vi.mocked(fs.readFile);

describe("resource paths", () => {
  beforeEach(() => {
    readFile.mockReset();
  });

  test("one selected profile supplies paths for the entire command", async () => {
    readFile
      .mockResolvedValueOnce(
        JSON.stringify({
          inputs: { installDir: "~/sample" },
          outputs: { baseDir: "out", graph: { dir: "graphs" } },
          profiles: { demo: { outputs: { unzip: { dir: "xml" }, zip: { name: "demo.zip" } } } },
        })
      )
      .mockResolvedValue('{"outputs":{"baseDir":"other"}}');
    const paths = await loadResourcePaths({ profile: "demo", config: "custom.config.jsonc" });
    expect(paths.installDir).toBe(path.join(homedir(), "sample"));
    expect(paths.resources()).toBe("/project/out/xml");
    expect(paths.extraction()).toBe("/project/out/xml");
    expect(paths.graph("Some seed")).toBe("/project/out/graphs/Some_seed");
    expect(paths.archive()).toBe("/project/out/archives/demo.zip");
    expect(paths.resources("explicit-root")).toBe("/project/explicit-root");
    expect(paths.archive("explicit.zip")).toBe("/project/explicit.zip");
    expect(paths.graph("Some seed", "explicit-graph")).toBe("/project/explicit-graph");
    expect(paths.projectPath("/absolute")).toBe("/absolute");
    expect(readFile).toHaveBeenCalledExactlyOnceWith(path.resolve("custom.config.jsonc"), "utf8");
  });

  test("prefers a local config, falling back to the project only when absent", async () => {
    const missing = Object.assign(new Error("missing"), { code: "ENOENT" });
    readFile
      .mockResolvedValueOnce('{"outputs":{"baseDir":"local"}}')
      .mockRejectedValueOnce(missing)
      .mockResolvedValueOnce('{"outputs":{"baseDir":"root"}}')
      .mockRejectedValue(missing);
    expect((await loadResourcePaths({})).resources()).toBe("/project/local/resources");
    expect((await loadResourcePaths({})).resources()).toBe("/project/root/resources");
    const defaults = await loadResourcePaths({});
    expect(defaults.resources()).toBe("/project/.civ7/outputs/resources");
    expect(defaults.extraction()).toBe("/project/.civ7/outputs/extracted");
    expect(readFile).toHaveBeenNthCalledWith(1, path.resolve("civ.config.jsonc"), "utf8");
    expect(readFile).toHaveBeenNthCalledWith(3, "/project/civ.config.jsonc", "utf8");
  });

  test("an explicit missing config or an unreadable default cannot silently change the destination", async () => {
    readFile
      .mockRejectedValueOnce(Object.assign(new Error("missing"), { code: "ENOENT" }))
      .mockRejectedValueOnce(Object.assign(new Error("denied"), { code: "EACCES" }));
    await expect(loadResourcePaths({ config: "absent.jsonc" })).rejects.toThrow("missing");
    await expect(loadResourcePaths({})).rejects.toThrow("denied");
    expect(readFile).toHaveBeenCalledTimes(2);
  });
});
