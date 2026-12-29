import { EventEmitter } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zipResources } from "@civ7/plugin-files";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import DocsServe from "../../../src/commands/docs/serve";
import { startDocsifyPreview } from "../../../src/docsify-preview";
import { run } from "../../run";

vi.mock("../../../src/docsify-preview", () => ({ startDocsifyPreview: vi.fn() }));

const spawn = vi.fn((_options: { cmd: string[]; cwd: string }) => ({
  exited: Promise.resolve(0),
  kill: vi.fn(),
}));

describe("docs serve", () => {
  let root: string;
  let resources: string;
  let custom: string;
  let archive: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "civ7 docs-"));
    writeFileSync(join(root, "package.json"), '{"workspaces":[]}');
    custom = join(root, "other docs");
    resources = join(root, ".civ7/outputs/resources");
    archive = join(root, ".civ7/outputs/archives/civ7-official-resources.zip");
    for (const dir of [resources, custom, join(root, "apps/docs"), join(root, "docs")]) {
      mkdirSync(dir, { recursive: true });
    }
    for (const site of [custom, join(root, "apps/docs")])
      writeFileSync(join(site, "docs.json"), "{}");
    for (const site of [custom, join(root, "docs")])
      writeFileSync(join(site, "index.html"), "docs");
    writeFileSync(join(resources, "sample.xml"), "from directory");
    writeFileSync(join(resources, ".git"), "gitdir: private");
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.stubEnv("CI", "");
    vi.stubGlobal("Bun", { spawn });
    vi.mocked(startDocsifyPreview).mockImplementation(async () => {
      const server = new EventEmitter();
      setImmediate(() => server.emit("close"));
      return {
        server: server as Awaited<ReturnType<typeof startDocsifyPreview>>["server"],
        url: "http://127.0.0.1:4000",
      };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  test("serves Mintlify with the archive and its matching download, not the fallback", async () => {
    await zipResources({
      projectRoot: root,
      srcDir: resources,
      out: archive,
      include: ["sample.xml"],
      exclude: [],
    });
    writeFileSync(join(resources, "sample.xml"), "newer local resource");
    await run(DocsServe, []);
    const site = join(root, "apps/docs");
    const dest = join(site, "public/civ7-official");
    expect(readFileSync(join(dest, "resources/sample.xml"), "utf8")).toBe("from directory");
    expect(readFileSync(join(dest, "civ7-official-resources.zip"))).toEqual(readFileSync(archive));
    expect(spawn.mock.calls[0][0].cwd).toBe(site);
    expect(spawn.mock.calls[0][0].cmd).toContain("dev");
  });

  test.each(["mint", "docsify"])(
    "prepares and serves only the selected %s root",
    async (engine) => {
      await run(DocsServe, ["--engine", engine, "--siteDir", "other docs", "--port", "4012"]);
      const files = join(custom, engine === "mint" ? "public" : "", "civ7-official/resources");
      expect(readFileSync(join(files, "sample.xml"), "utf8")).toBe("from directory");
      if (engine === "mint") {
        expect(spawn.mock.calls[0][0].cwd).toBe(custom);
        expect(spawn.mock.calls[0][0].cmd).toContain("4012");
      } else {
        expect(startDocsifyPreview).toHaveBeenCalledWith(custom, "127.0.0.1", 4012);
      }
      expect(existsSync(join(files, ".git"))).toBe(false);
      expect(existsSync(join(root, "public"))).toBe(false);
      expect(existsSync(join(root, "apps/docs/public"))).toBe(false);
    }
  );

  test("serves the project Docsify reader without publishing game data", async () => {
    await run(DocsServe, ["--engine", "docsify", "--host", "127.0.0.1", "--no-open"]);
    const cwd = join(root, "docs");
    expect(startDocsifyPreview).toHaveBeenCalledWith(cwd, "127.0.0.1", 4000);
    expect(spawn).not.toHaveBeenCalled();
    expect(existsSync(join(cwd, "civ7-official"))).toBe(false);
  });

  test("skips a broken resource input when requested and does not open a browser", async () => {
    mkdirSync(archive, { recursive: true });
    await run(DocsServe, ["--skipSync", "--siteDir", custom, "--no-open"]);
    expect(existsSync(join(custom, "public"))).toBe(false);
    expect(spawn).toHaveBeenCalledOnce();
    expect(spawn.mock.calls[0][0].cmd).toContain("--no-open");
  });

  test("rejects an absent site, a plain file or a directory without an entry before staging", async () => {
    for (const name of ["missing", "package.json", ".civ7"]) {
      await expect(run(DocsServe, ["--siteDir", name])).rejects.toThrow();
    }
    expect(existsSync(join(root, ".civ7/public"))).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
  });

  test("does not follow a public asset symlink into another site", async () => {
    symlinkSync(join(root, "docs"), join(custom, "public"), "dir");
    await expect(run(DocsServe, ["--siteDir", custom])).rejects.toThrow();
    expect(existsSync(join(root, "docs/civ7-official"))).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
  });

  test("prepares resources in CI without starting a server or browser", async () => {
    vi.stubEnv("CI", "1");
    await run(DocsServe, ["--siteDir", custom]);
    expect(readFileSync(join(custom, "public/civ7-official/resources/sample.xml"), "utf8")).toBe(
      "from directory"
    );
    expect(spawn).not.toHaveBeenCalled();
  });

  test("reports a preview process failure to the calling shell", async () => {
    spawn.mockReturnValueOnce({ exited: Promise.resolve(7), kill: vi.fn() });
    await expect(run(DocsServe, ["--skipSync"])).rejects.toMatchObject({
      message: "Docs preview exited with code 7.",
      oclif: { exit: 7 },
    });
  });
});
