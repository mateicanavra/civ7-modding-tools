import { describe, expect, it } from "vitest";
import {
  DEFAULT_INSTALL_DIR_DARWIN,
  DEFAULT_INSTALL_DIR_WIN32,
  graphSeedDirectory,
  parseResourceConfig,
  resolveResourceProfile,
} from "../../src/index.js";

describe("resource profiles", () => {
  it("uses the standard archive and output layout without a profile", () => {
    expect(resolveResourceProfile({}, { platform: "linux" })).toEqual({
      name: "default",
      found: false,
      installDir: "",
      baseDir: ".civ7/outputs",
      zipDir: "archives",
      zipName: "civ7-official-resources.zip",
      unzipDir: "extracted",
      resourceDir: "resources",
      graphDir: "graph",
      include: [],
      exclude: [],
    });
  });

  it("inherits global fields separately and selects a profile without a description", () => {
    const config = parseResourceConfig(`{
      // Output overrides are field-by-field.
      "outputs": {"baseDir": "global", "zip": {"name":"base.zip", "dir":"archives"}, "graph":{"dir":"graphs"}},
      "profiles": {"docs": {
        "outputs": {"baseDir":"docs", "zip":{"name":"one.zip"}, "unzip":{"dir":"assets"}},
        "zip": {"include":["Assets/*"], "exclude":["*.xml"]}
      }},
    }`);
    const pick = (profile: string) =>
      resolveResourceProfile(config, { platform: "linux", profile });
    const first = pick("docs");
    expect(first).toMatchObject({
      found: true,
      baseDir: "docs",
      zipName: "one.zip",
      zipDir: "archives",
      unzipDir: "assets",
      resourceDir: "assets",
      graphDir: "graphs",
      include: ["Assets/*"],
      exclude: [],
    });
    expect(pick("missing")).toMatchObject({
      found: false,
      baseDir: "global",
      zipName: "base.zip",
      unzipDir: "extracted",
      resourceDir: "resources",
      include: [],
    });
    expect(pick("docs")).toEqual(first);
    expect(pick("constructor").found).toBe(false);
  });

  it("copies the selected filters and honors exclusions with no includes", () => {
    const zip = { include: [] as string[], exclude: ["*.dds"] };
    const profile = resolveResourceProfile(
      { profiles: { default: { zip } } },
      { platform: "linux" }
    );
    zip.exclude.push("*.xml");
    expect(profile.exclude).toEqual(["*.dds"]);
  });

  it("selects the flag, input, fallback and platform default in that order", () => {
    const config = parseResourceConfig('{"inputs":{"installDir":"~/input"},"src_path":"~/source"}');
    const host = { platform: "darwin" };
    expect(resolveResourceProfile(config, { ...host, installDir: "~/flag" }).installDir).toBe(
      "~/flag"
    );
    expect(resolveResourceProfile(config, host).installDir).toBe("~/input");
    expect(resolveResourceProfile({ src_path: "~/source" }, host).installDir).toBe("~/source");
    expect(resolveResourceProfile({}, host).installDir).toBe(DEFAULT_INSTALL_DIR_DARWIN);
    expect(resolveResourceProfile({}, { platform: "win32" }).installDir).toBe(
      DEFAULT_INSTALL_DIR_WIN32
    );
  });

  it("uses one safe seed segment for the graph", () => {
    expect(graphSeedDirectory("Seed With Spaces!%")).toBe("Seed_With_Spaces__");
    expect(graphSeedDirectory("Table:ID")).toBe("Table:ID");
    expect(() => graphSeedDirectory("..")).toThrow();
  });

  it("rejects partial JSONC instead of using a prefix as a profile", () => {
    expect(() => parseResourceConfig('{"outputs":{"baseDir":"wrong"}')).toThrow(/JSONC at offset/);
  });

  it.each([
    ['{"profiles":{"custom":{"zip":{"include":"wrong"}}}}', "/profiles/custom/zip/include"],
    ['{"profiles":{"default":{"zip":{"exclude":[42]}}}}', "/profiles/default/zip/exclude/0"],
    ['{"outputs":{"zip":{"name":false}}}', "/outputs/zip/name"],
    ['{"outputs":{"unzip":{"dir":""}}}', "/outputs/unzip/dir"],
    ['{"profiles":{"docs":{"outputs":{"baseDir":""}}}}', "/profiles/docs/outputs/baseDir"],
    ['{"output":{"baseDir":"alternate"}}', "Invalid resource config"],
    ['{"outputs":{"unzip":{"dir":"/absolute"}}}', "/outputs/unzip/dir"],
    ['{"outputs":{"unzip":{"dir":"foo/../danger"}}}', "/outputs/unzip/dir"],
    ['{"outputs":{"zip":{"dir":"~/home"}}}', "/outputs/zip/dir"],
    ['{"outputs":{"zip":{"name":"../outside"}}}', "/outputs/zip/name"],
    ['{"src_path":true}', "/src_path"],
    ['{"inputs":{"installDir":{}}}', "/inputs/installDir"],
  ])("rejects malformed fields in %s", (text, location) => {
    expect(() => parseResourceConfig(text)).toThrow(location);
  });
});
