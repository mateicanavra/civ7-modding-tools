import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stageResourceFiles, unzipResources, zipResources } from "../../src/index";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, renameSync: vi.fn(fs.renameSync) };
});

describe("resource archives", () => {
  let projectRoot: string;
  let srcDir: string;
  let zip: string;
  let dest: string;

  beforeEach(() => {
    projectRoot = mkdtempSync(join(tmpdir(), "civ7 files-"));
    srcDir = join(projectRoot, "input");
    zip = join(projectRoot, "archive.zip");
    dest = join(projectRoot, "out", "resources");
    mkdirSync(join(srcDir, "Assets"), { recursive: true });
    writeFileSync(join(srcDir, "Assets", "test.xml"), "fixture");
    writeFileSync(join(srcDir, "other.png"), "ignore");
  });
  afterEach(() => {
    vi.mocked(renameSync).mockReset();
    rmSync(projectRoot, { recursive: true, force: true });
  });

  const pack = (include: string[], exclude: string[] = []) =>
    zipResources({ projectRoot, srcDir, out: zip, include, exclude });
  const unpack = () => unzipResources({ projectRoot, zip, dest });

  it("honors include globs and does not replace a good archive when nothing matches", async () => {
    const summary = await pack(["Assets/*"]);
    expect(summary.uncompressedSizeBytes).toBe(7);
    const previous = readFileSync(zip);
    await expect(pack(["missing/*"])).rejects.toThrow(/zip exited|archive is empty/);
    mkdirSync(join(srcDir, "Empty"));
    await expect(pack(["Empty/*"])).rejects.toThrow(/zip exited|archive is empty/);
    expect(readFileSync(zip)).toEqual(previous);
    expect(readdirSync(projectRoot).sort()).toEqual(["archive.zip", "input"]);
    await unpack();
    expect(readFileSync(join(dest, "Assets", "test.xml"), "utf8")).toBe("fixture");
    expect(existsSync(join(dest, "other.png"))).toBe(false);
  });

  it("prepares just the selected files and preserves the previous set on copy or archive failure", async () => {
    const siteRoot = join(projectRoot, "site");
    const publicDir = join(siteRoot, "public/civ7-official");
    const input = {
      projectRoot,
      siteRoot,
      publicDir,
      archive: zip,
      source: srcDir,
    };
    const stage = () => stageResourceFiles(input);
    const file = join(publicDir, "resources/Assets/test.xml");
    const download = join(publicDir, "archive.zip");
    mkdirSync(publicDir, { recursive: true });
    writeFileSync(join(publicDir, "guide.png"), "guide");
    await pack(["Assets/*"]);
    expect(await stage()).toBe("archive");
    const published = readFileSync(download);
    writeFileSync(zip, "not an archive");
    await expect(stage()).rejects.toThrow();
    expect(readFileSync(download)).toEqual(published);
    rmSync(zip);
    writeFileSync(join(srcDir, "Assets/test.xml"), "updated");
    symlinkSync(join(projectRoot, "outside"), join(srcDir, "unreadable"));
    await expect(stage()).rejects.toThrow();
    expect(readFileSync(file, "utf8")).toBe("fixture");
    expect(readFileSync(download)).toEqual(published);
    rmSync(join(srcDir, "unreadable"));
    writeFileSync(join(srcDir, ".git"), "gitdir: private");
    expect(await stage()).toBe("directory");
    expect(readFileSync(file, "utf8")).toBe("updated");
    expect(existsSync(join(publicDir, "resources/.git"))).toBe(false);
    expect(readdirSync(publicDir).sort()).toEqual(["guide.png", "resources"]);
    expect(readFileSync(join(publicDir, "guide.png"), "utf8")).toBe("guide");
  });

  it("does not empty a preview for missing inputs or replace a checkout or a source", async () => {
    const siteRoot = join(projectRoot, "site");
    const publicDir = join(siteRoot, "public");
    const input = {
      projectRoot,
      siteRoot,
      publicDir,
      archive: zip,
      source: srcDir,
    };
    const resources = join(publicDir, "resources");
    mkdirSync(resources, { recursive: true });
    writeFileSync(join(resources, "receipt"), "working");
    expect(await stageResourceFiles({ ...input, source: join(projectRoot, "absent") })).toBe(
      "missing"
    );
    await expect(stageResourceFiles({ ...input, source: resources })).rejects.toThrow();
    writeFileSync(join(resources, ".git"), "gitdir: private");
    await expect(stageResourceFiles(input)).rejects.toThrow();
    expect(readFileSync(join(resources, "receipt"), "utf8")).toBe("working");
  });

  it("keeps harmless engine placeholders but refuses to distribute private archive metadata", async () => {
    const siteRoot = join(projectRoot, "site");
    const publicDir = join(siteRoot, "files");
    const stage = () =>
      stageResourceFiles({ projectRoot, siteRoot, publicDir, archive: zip, source: srcDir });
    writeFileSync(join(srcDir, "Assets/.p4keep"), "");
    await pack([], []);
    expect(await stage()).toBe("archive");
    const published = readFileSync(join(publicDir, "archive.zip"));
    writeFileSync(join(srcDir, "Assets/.git"), "gitdir: private");
    await pack([], []);
    await expect(stage()).rejects.toThrow(/hidden/);
    expect(readFileSync(join(publicDir, "archive.zip"))).toEqual(published);
  });

  it.each(["archive", "directory"])(
    "does not remove a preview link used to reach the %s input",
    async (kind) => {
      const siteRoot = join(projectRoot, "site");
      const publicDir = join(siteRoot, "public");
      const resources = join(publicDir, "resources");
      mkdirSync(resources, { recursive: true });
      const link = join(resources, "selected");
      symlinkSync(projectRoot, link, "junction");
      writeFileSync(join(resources, "receipt"), "previous");
      writeFileSync(join(publicDir, "archive.zip"), "previous download");
      if (kind === "archive") await pack(["Assets/*"]);
      await expect(
        stageResourceFiles({
          projectRoot,
          siteRoot,
          publicDir,
          source: join(link, "input"),
          archive: join(link, "archive.zip"),
        })
      ).rejects.toThrow(/outside the extraction destination/);
      expect(readFileSync(join(resources, "receipt"), "utf8")).toBe("previous");
      expect(readFileSync(join(publicDir, "archive.zip"), "utf8")).toBe("previous download");
      expect(existsSync(join(link, "input"))).toBe(true);
    }
  );

  it("accepts a matched zero-byte file", async () => {
    writeFileSync(join(srcDir, "marker"), "");
    expect((await pack(["marker"])).uncompressedSizeBytes).toBe(0);
    await unpack();
    expect(readFileSync(join(dest, "marker"), "utf8")).toBe("");
  });

  it("preserves existing files on failure and replaces them after successful extraction", async () => {
    mkdirSync(dest, { recursive: true });
    const original = join(dest, "stale");
    writeFileSync(original, "previous");
    writeFileSync(zip, "not a zip");
    await expect(unpack()).rejects.toThrow(/archive is empty or unreadable/);
    expect(readFileSync(original, "utf8")).toBe("previous");
    await pack([], ["*.png"]);
    await unpack();
    expect(readdirSync(dest)).toEqual(["Assets"]);
    expect(readFileSync(join(dest, "Assets", "test.xml"), "utf8")).toBe("fixture");
  });

  it("protects configured submodules before and after initialization, including aliases", async () => {
    writeFileSync(
      join(projectRoot, ".gitmodules"),
      '[submodule "fixture"]\n\tpath = "out/resources"\n'
    );
    await pack(["Assets/*"]);
    await expect(unpack()).rejects.toThrow(/submodule/);
    expect(existsSync(dirname(dest))).toBe(false);
    mkdirSync(dest, { recursive: true });
    writeFileSync(join(dest, ".git"), "gitdir: fixture");
    writeFileSync(join(dest, "receipt"), "official");
    const alias = join(projectRoot, "alias");
    symlinkSync(dirname(dest), alias, "junction");
    for (const output of [
      dest,
      dirname(dest),
      join(dest, "child"),
      join(alias, "resources", "child"),
    ]) {
      await expect(unzipResources({ projectRoot, zip, dest: output })).rejects.toThrow(/submodule/);
    }
    await expect(
      zipResources({ projectRoot, srcDir, out: join(dest, "copy.zip"), include: [], exclude: [] })
    ).rejects.toThrow(/submodule/);
    expect(readFileSync(join(dest, ".git"), "utf8")).toBe("gitdir: fixture");
    expect(readFileSync(join(dest, "receipt"), "utf8")).toBe("official");
    expect(readdirSync(dest).sort()).toEqual([".git", "receipt"]);
  });

  it.each(["file", "parent", "alias", "chain"])(
    "keeps the previous extraction when the ZIP depends on a link inside it (%s)",
    async (kind) => {
      await pack(["Assets/*"]);
      mkdirSync(dest, { recursive: true });
      writeFileSync(join(dest, "receipt"), "previous");
      const link = join(dest, "input.zip");
      symlinkSync(zip, link);
      let input = link;
      if (kind === "parent") {
        symlinkSync(projectRoot, join(dest, "outside"), "junction");
        input = join(dest, "outside", "archive.zip");
      } else if (kind === "alias") {
        symlinkSync(dest, join(projectRoot, "alias"), "junction");
        input = join(projectRoot, "alias", "input.zip");
      } else if (kind === "chain") {
        input = join(projectRoot, "alias.zip");
        symlinkSync(link, input);
      }
      await expect(unzipResources({ projectRoot, zip: input, dest })).rejects.toThrow(
        /outside the extraction destination/
      );
      expect(readFileSync(input)).toEqual(readFileSync(zip));
      expect(readFileSync(join(dest, "receipt"), "utf8")).toBe("previous");
      expect(readdirSync(dirname(dest))).toEqual(["resources"]);
    }
  );

  it("allows independent aliases for the ZIP and the output parent", async () => {
    const alias = join(projectRoot, "alias");
    symlinkSync(projectRoot, alias, "junction");
    const input = join(alias, "outside.zip");
    await pack(["Assets/*"]);
    symlinkSync(zip, input);
    mkdirSync(dest, { recursive: true });
    const output = join(alias, "out", "resources");
    const summary = await unzipResources({ projectRoot, zip: input, dest: output });
    expect(summary.outputPath).toBe(output);
    expect(summary.archiveSizeBytes).toBe(readFileSync(input).length);
    expect(readFileSync(join(dest, "Assets/test.xml"), "utf8")).toBe("fixture");
  });

  function expectRecoverable(error: unknown) {
    const backup = String(error).split("Recover the previous directory from ")[1];
    if (!backup) throw new Error("Missing recovery directory");
    expect(readFileSync(join(backup, "receipt"), "utf8")).toBe("previous");
  }

  it("refuses a destination symlink even with a trailing separator", async () => {
    await pack(["Assets/*"]);
    mkdirSync(dest, { recursive: true });
    writeFileSync(join(dest, "receipt"), "previous");
    const alias = join(projectRoot, "alias");
    symlinkSync(dest, alias, "junction");
    await expect(unzipResources({ projectRoot, zip, dest: alias + sep })).rejects.toThrow(
      /symlink destination/
    );
    expect(readFileSync(join(dest, "receipt"), "utf8")).toBe("previous");
  });

  it.each([false, true])(
    "preserves both preview outputs on download failure (replaced: %s)",
    async (replaced) => {
      const siteRoot = join(projectRoot, "site");
      const publicDir = join(siteRoot, "public");
      const files = join(publicDir, "resources");
      const download = join(publicDir, "archive.zip");
      mkdirSync(files, { recursive: true });
      writeFileSync(join(files, "receipt"), "previous");
      writeFileSync(download, "previous download");
      await pack(["Assets/*"]);
      const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
      vi.mocked(renameSync)
        .mockImplementationOnce(actual.renameSync)
        .mockImplementationOnce(actual.renameSync)
        .mockImplementationOnce(() => {
          if (replaced) {
            actual.renameSync(files, join(publicDir, "moved"));
            mkdirSync(files);
            writeFileSync(join(files, "other"), "concurrent");
          }
          throw new Error("download failed");
        });
      const publish = stageResourceFiles({
        projectRoot,
        siteRoot,
        publicDir,
        archive: zip,
        source: srcDir,
      });
      if (replaced) {
        const error = await publish.catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(AggregateError);
        expect(readFileSync(join(files, "other"), "utf8")).toBe("concurrent");
        expectRecoverable(error);
      } else {
        await expect(publish).rejects.toThrow("download failed");
        expect(readFileSync(join(files, "receipt"), "utf8")).toBe("previous");
      }
      expect(readFileSync(download, "utf8")).toBe("previous download");
    }
  );

  it.each([false, true])(
    "preserves the previous extraction on promotion failure (occupied: %s)",
    async (occupied) => {
      await pack(["Assets/*"]);
      mkdirSync(dest, { recursive: true });
      writeFileSync(join(dest, "receipt"), "previous");
      const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
      vi.mocked(renameSync)
        .mockImplementationOnce(actual.renameSync)
        .mockImplementationOnce(() => {
          if (occupied) {
            mkdirSync(dest);
            writeFileSync(join(dest, "other"), "concurrent");
          }
          throw new Error("promotion failed");
        });
      if (occupied) {
        const error = await unpack().catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(AggregateError);
        expect(readFileSync(join(dest, "other"), "utf8")).toBe("concurrent");
        expectRecoverable(error);
      } else {
        await expect(unpack()).rejects.toThrow("promotion failed");
        expect(readFileSync(join(dest, "receipt"), "utf8")).toBe("previous");
        expect(readdirSync(dirname(dest))).toEqual(["resources"]);
      }
    }
  );

  it("compares the real archive location through a symlinked parent", async () => {
    const parent = join(projectRoot, "real");
    const alias = join(projectRoot, "alias");
    mkdirSync(parent);
    symlinkSync(parent, alias, "junction");
    zip = join(parent, "data", "out.zip");
    dest = join(alias, "data");
    await pack(["Assets/*"]);
    await expect(unpack()).rejects.toThrow(/archive/);
    expect(existsSync(zip)).toBe(true);
  });

  it("refuses another checkout, the workspace itself, and overlapping inputs", async () => {
    await pack(["Assets/*"]);
    mkdirSync(dest, { recursive: true });
    writeFileSync(join(dest, ".git"), "other checkout");
    await expect(unpack()).rejects.toThrow(/Git checkout/);
    expect(readFileSync(join(dest, ".git"), "utf8")).toBe("other checkout");
    await expect(unzipResources({ projectRoot, zip, dest: projectRoot })).rejects.toThrow(
      /project/
    );
    await expect(unzipResources({ projectRoot, zip, dest: zip })).rejects.toThrow(/archive/);
    await expect(
      zipResources({ projectRoot, srcDir, out: join(srcDir, "copy.zip"), include: [], exclude: [] })
    ).rejects.toThrow(/outside/);
    expect(existsSync(zip)).toBe(true);
  });

  it("rejects missing inputs and option-like patterns before writing", async () => {
    await expect(unpack()).rejects.toThrow(/Source zip not found/);
    await expect(pack(["-q"])).rejects.toThrow(/patterns/);
    rmSync(srcDir, { recursive: true });
    await expect(pack([])).rejects.toThrow(/Source directory not found/);
    expect(existsSync(zip)).toBe(false);
  });
});
