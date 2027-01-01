import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import {
  chmod,
  link,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import {
  canonicalValueDigest,
  STUDIO_CATALOG_DIRECTORY,
  SWOOPER_PHYSICS_MOD_ID,
} from "@civ7/studio-run-workspace";
import { serializeSwooperMapConfig } from "@swooper/swooper-physics/authoring";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { admitStandardMapConfig } from "@swooper/swooper-physics/standard/map-config";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createMapConfigSource } from "../../src/runtime/adapters/map-config-source.js";
import { createMapRealization } from "../../src/runtime/adapters/map-realization.js";
import { checkProgram } from "../runtime/installed-script.js";

const catalog = "packages/swooper-physics/src/maps/configs";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, renameSync: vi.fn(fs.renameSync), linkSync: vi.fn(fs.linkSync) };
});

function current(
  canonicalConfig: (typeof standardMapConfigs)[number],
  original = canonicalConfig,
  mustExist = true
) {
  return {
    canonicalConfig,
    intent: "current" as const,
    startingCopy: { digest: canonicalValueDigest(original), mustExist },
  };
}

async function seedCatalog(directory: string) {
  for (const config of standardMapConfigs) {
    await writeFile(
      join(directory, config.id + ".config.json"),
      serializeSwooperMapConfig(config).content
    );
  }
}

async function saveFixture(id = `test-${randomUUID()}`) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "studio-save-")));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, catalog);
  await mkdir(directory, { recursive: true });
  const canonicalConfig = serializeMapConfigEnvelope({ ...standardMapConfigs[0], id });
  const filename = `${id}.config.json`;
  const target = join(directory, filename);
  const modsDirectory = join(root, "Mods");
  const installed = join(modsDirectory, SWOOPER_PHYSICS_MOD_ID);
  const bytes = serializeSwooperMapConfig(canonicalConfig).content;

  function acquire() {
    const installation = tryAcquireInstallation(modsDirectory);
    if (!installation) throw new Error("Missing fixture installation.");
    onTestFinished(installation.release);
    const deployFiles = vi.fn(installation.deployFiles);
    const ports = createMapRealization({
      repoRoot: root,
      workspaceRoot: join(root, "workspace"),
      installation: { ...installation, deployFiles },
    });
    return { installation, deployFiles, ports };
  }

  return {
    root,
    directory,
    filename,
    target,
    canonicalConfig,
    modsDirectory,
    installed,
    expected: { bytes },
    acquire,
    ...acquire(),
  };
}

async function previousInstall() {
  const f = await saveFixture("river-trial");
  await seedCatalog(f.directory);
  await mkdir(f.installed);
  const previous = join(f.installed, "previous");
  await writeFile(previous, "original");
  const source = await f.ports.prepareSource({
    canonicalConfig: f.canonicalConfig,
    intent: "create",
  });
  expect(await source.write()).toBe("written");
  async function verifyPrevious() {
    expect(await readdir(f.installed)).toEqual(["previous"]);
    expect(await readFile(previous, "utf8")).toBe("original");
  }
  return {
    ...f,
    source,
    verifyPrevious,
    sibling: join(f.directory, "sundered-archipelago.config.json"),
  };
}

describe("Save & Deploy", () => {
  it("uses the current checkout with an absent then stale app, preserving release order and later sibling edits", async () => {
    const f = await saveFixture("swooper-earthlike");
    await seedCatalog(f.directory);
    const unrelated = join(f.directory, "unrelated.config.json");
    await writeFile(unrelated, "not a release member");
    const edit = JSON.parse(f.expected.bytes);
    edit.config["foundation-mantle"].mesh.computeMesh.config.plateCount = 29;
    const earth = admitStandardMapConfig(edit);
    const source = await f.ports.prepareSource(current(earth, standardMapConfigs[0]));
    expect(await source.write()).toBe("written");
    expect(await f.ports.deployStable(source)).toEqual({ deployed: true });
    expect(f.deployFiles).toHaveBeenCalledTimes(1);
    expect(tryAcquireInstallation(f.modsDirectory)).toBeUndefined();
    const maps = join(f.installed, "maps");
    const program = new URL(
      "../../../../packages/map-realization/dist/program.json",
      import.meta.url
    );
    const { programSha256 } = JSON.parse(await readFile(program, "utf8"));
    const script = (id: string) => readFile(join(maps, id + ".js"), "utf8");
    const release = standardMapConfigs.map((config) => config.id + ".js");
    expect((await readdir(maps)).sort()).toEqual([...release].sort());
    checkProgram(await script(earth.id), earth, programSha256);
    await expect(stat(join(f.root, "apps"))).rejects.toMatchObject({ code: "ENOENT" });
    f.installation.release();

    const app = join(f.root, "apps/swooper-physics-map-mod", STUDIO_CATALOG_DIRECTORY);
    await mkdir(app, { recursive: true });
    await writeFile(app + ".json", "obsolete inventory");
    await writeFile(join(app, "old.js"), "obsolete script");
    const sibling = admitStandardMapConfig({ ...standardMapConfigs[2], name: "Later archipelago" });
    await writeFile(
      join(f.directory, sibling.id + ".config.json"),
      serializeSwooperMapConfig(sibling).content
    );
    const next = f.acquire();
    edit.config["foundation-mantle"].mesh.computeMesh.config.plateCount = 30;
    const river = admitStandardMapConfig({ ...edit, id: "river-trial", name: "River Trial" });
    const created = await next.ports.prepareSource({ canonicalConfig: river, intent: "create" });
    expect(await created.write()).toBe("written");
    expect(await next.ports.deployStable(created)).toEqual({ deployed: true });
    expect(next.deployFiles).toHaveBeenCalledTimes(1);
    const paths = next.deployFiles.mock.calls[0][0].files.map((file) => file.relativePath);
    expect(paths.filter((path) => path.startsWith("maps/"))).toEqual(
      [...release, river.id + ".js"].map((name) => "maps/" + name)
    );
    expect((await readdir(maps)).sort()).toEqual([...release, river.id + ".js"].sort());
    for (const config of [earth, admitStandardMapConfig(standardMapConfigs[1]), sibling, river])
      checkProgram(await script(config.id), config, programSha256);
    expect(await readFile(app + ".json", "utf8")).toBe("obsolete inventory");
    expect(await readFile(join(app, "old.js"), "utf8")).toBe("obsolete script");
  });

  it("refuses a different saved revision before installation", async () => {
    const f = await previousInstall();
    await expect(
      f.ports.deployStable({ ...f.source, sourceSha256: "0".repeat(64) })
    ).rejects.toThrow("requested revision");
    expect(f.deployFiles).not.toHaveBeenCalled();
    await f.verifyPrevious();
    expect(await f.source.rollback()).toEqual({ deleted: true });
  });

  it.each([
    "missing",
    "malformed",
    "wrong ID",
    "invalid recipe",
    "directory",
    "symlink",
    "hardlink",
    "redirected catalog",
  ])("refuses a %s release source without substituting a shipped version", async (kind) => {
    const f = await previousInstall();
    const other = join(f.root, "other");
    await rename(f.sibling, other);
    if (kind === "malformed") await writeFile(f.sibling, "{");
    if (kind === "wrong ID") await writeFile(f.sibling, f.expected.bytes);
    if (kind === "invalid recipe") {
      const bad = JSON.parse(await readFile(other, "utf8"));
      bad.config["foundation-mantle"].mesh.computeMesh.config.plateCount = "invalid";
      await writeFile(f.sibling, JSON.stringify(bad));
    }
    if (kind === "directory") await mkdir(f.sibling);
    if (kind === "symlink") await symlink(other, f.sibling);
    if (kind === "hardlink") await link(other, f.sibling);
    if (kind === "redirected catalog") {
      await rename(other, f.sibling);
      await rename(f.directory, other);
      await symlink(other, f.directory);
    }
    await expect(f.ports.deployStable(f.source)).rejects.toThrow();
    expect(f.deployFiles).not.toHaveBeenCalled();
    await f.verifyPrevious();
    if (kind === "redirected catalog")
      await expect(f.source.rollback()).rejects.toThrow("redirect");
    else expect(await f.source.rollback()).toEqual({ deleted: true });
  });

  it.each(["selected", "sibling", "identical replacement", "redirect"])(
    "refuses to promote a staged catalog after a change to the %s",
    async (kind) => {
      const f = await previousInstall();
      const previous = await stat(f.installed);
      f.deployFiles.mockImplementation((input) => {
        const { assertFresh } = input;
        if (!assertFresh) throw new Error("Missing freshness assertion");
        return f.installation.deployFiles({
          ...input,
          assertFresh() {
            const path = kind === "selected" ? f.target : f.sibling;
            if (kind === "identical replacement" || kind === "redirect") {
              const other = join(f.root, "other");
              fs.renameSync(path, other);
              if (kind === "redirect") fs.symlinkSync(other, path);
              else fs.copyFileSync(other, path);
            } else fs.writeFileSync(path, "concurrent");
            return assertFresh();
          },
        });
      });
      await expect(f.ports.deployStable(f.source)).rejects.toThrow(
        /changed during Save|regular map source/
      );
      await f.verifyPrevious();
      expect((await stat(f.installed)).ino).toBe(previous.ino);
      if (kind === "selected") {
        await expect(f.source.rollback()).rejects.toThrow("changed during Save");
        expect(await readFile(f.target, "utf8")).toBe("concurrent");
      } else expect(await f.source.rollback()).toEqual({ deleted: true });
    }
  );

  it("cannot deploy on a released claim or displace its successor", async () => {
    const f = await previousInstall();
    f.installation.release();
    const next = f.acquire();
    await expect(f.ports.deployStable(f.source)).rejects.toThrow("released");
    expect(f.deployFiles).not.toHaveBeenCalled();
    next.installation.assertOwned();
    await f.verifyPrevious();
  });

  it("restores the previous install and allows guarded source compensation on failed promotion", async () => {
    const f = await previousInstall();
    const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
    vi.mocked(fs.renameSync)
      .mockImplementationOnce(actual.renameSync)
      .mockImplementationOnce(() => {
        throw new Error("promotion failed");
      });
    await expect(f.ports.deployStable(f.source)).rejects.toThrow("promotion failed");
    await f.verifyPrevious();
    expect(await f.source.rollback()).toEqual({ deleted: true });
    f.installation.assertOwned();
  });

  it.each(["create", "current"] as const)(
    "rolls back newly written %s bytes only",
    async (intent) => {
      const f = await saveFixture();
      const source = await f.ports.prepareSource(
        intent === "create"
          ? { canonicalConfig: f.canonicalConfig, intent }
          : current(f.canonicalConfig, f.canonicalConfig, false)
      );
      expect(await source.write()).toBe("written");
      await writeFile(join(f.directory, "other"), "keep");
      expect(await source.rollback()).toEqual({ deleted: true });
      expect(await readdir(f.directory)).toEqual(["other"]);
    }
  );
  it.each([true, false])(
    "rejects metadata-only drift even when submitted content equals disk (mustExist=%s)",
    async (mustExist) => {
      const f = await saveFixture();
      const changed = { ...f.canonicalConfig, description: "Another author's description" };
      const bytes = serializeSwooperMapConfig(changed).content;
      await writeFile(f.target, bytes);
      const prior = await stat(f.target);
      const source = await f.ports.prepareSource(current(changed, f.canonicalConfig, mustExist));
      expect(await source.write()).toBe("source-conflict");
      expect(await source.rollback()).toEqual({});
      expect((await stat(f.target)).ino).toBe(prior.ino);
      expect(await readFile(f.target, "utf8")).toEqual(bytes);
    }
  );

  it("allows a bundled edit when the project matches the entire starting copy", async () => {
    const f = await saveFixture("swooper-earthlike");
    const { name, ...rest } = f.canonicalConfig;
    await writeFile(f.target, JSON.stringify({ ...rest, name }));
    const next = { ...f.canonicalConfig, name: "My Earthlike" };
    const source = await f.ports.prepareSource(current(next, f.canonicalConfig, false));
    expect(await source.write()).toBe("written");
    expect(await readFile(f.target, "utf8")).toEqual(serializeSwooperMapConfig(next).content);
  });

  it("does not recreate a deleted project map or a deleted confirmed publication", async () => {
    const f = await saveFixture();
    const first = await f.ports.prepareSource(current(f.canonicalConfig, f.canonicalConfig, false));
    expect(await first.write()).toBe("written");
    await rm(f.target);
    const next = await f.ports.prepareSource(
      current({ ...f.canonicalConfig, name: "Next" }, f.canonicalConfig)
    );
    expect(await next.write()).toBe("source-conflict");
    expect(await next.rollback()).toEqual({});
    expect(await readdir(f.directory)).toEqual([]);
  });

  it("keeps a competing first publication when the previously absent name becomes occupied", async () => {
    const f = await saveFixture();
    const source = await f.ports.prepareSource(
      current(f.canonicalConfig, f.canonicalConfig, false)
    );
    await writeFile(f.target, "competing");
    expect(await source.write()).toBe("source-conflict");
    expect(await source.rollback()).toEqual({});
    expect(await readFile(f.target, "utf8")).toBe("competing");
  });

  it.each(["non-UTF8", "malformed", "different ID", "invalid map"])(
    "never treats %s as an absent or matching source",
    async (kind) => {
      const f = await saveFixture();
      const other =
        kind === "different ID"
          ? { ...f.canonicalConfig, id: "different" }
          : { ...f.canonicalConfig, recipe: "unknown" };
      const bytes =
        kind === "non-UTF8"
          ? Buffer.from([0xff, 0, 0x0d, 0x0a])
          : Buffer.from(kind === "malformed" ? "{" : JSON.stringify(other));
      await writeFile(f.target, bytes);
      const source = await f.ports.prepareSource(current(f.canonicalConfig, other, false));
      expect(await source.write()).toBe("source-conflict");
      expect(await source.rollback()).toEqual({});
      expect(await readFile(f.target)).toEqual(bytes);
    }
  );

  it("rejects a shared inode even when the bytes match the opening copy", async () => {
    const f = await saveFixture();
    await writeFile(f.target, f.expected.bytes);
    await link(f.target, join(f.root, "other"));
    await expect(
      f.ports.prepareSource(current(f.canonicalConfig, f.canonicalConfig, false))
    ).rejects.toThrow("regular map source");
    expect(await readFile(f.target, "utf8")).toBe(f.expected.bytes);
  });

  it("restores original source formatting and permissions after an admitted edit", async () => {
    const f = await saveFixture();
    const previous = Buffer.from(JSON.stringify(f.canonicalConfig) + "\r\n");
    await writeFile(f.target, previous);
    await chmod(f.target, 0o600);
    const source = await f.ports.prepareSource(
      current({ ...f.canonicalConfig, name: "Changed" }, f.canonicalConfig)
    );
    expect(await source.write()).toBe("written");
    expect(await source.rollback()).toEqual({ restored: true });
    expect(await readFile(f.target)).toEqual(previous);
    expect((await stat(f.target)).mode & 0o777).toBe(0o600);
  });
  it.each(["shipped", "missing shipped", "custom"])(
    "refuses replacement on create: %s",
    async (kind) => {
      const f = await saveFixture(kind === "custom" ? "my-map" : "swooper-earthlike");
      if (kind !== "missing shipped") await writeFile(f.target, "original");
      const source = await f.ports.prepareSource({
        canonicalConfig: f.canonicalConfig,
        intent: "create",
      });
      expect(await source.write()).toBe("exists");
      expect(await source.rollback()).toEqual({});
      if (kind !== "missing shipped") expect(await readFile(f.target, "utf8")).toBe("original");
      else expect(await readdir(f.directory)).toEqual([]);
    }
  );
  it("allows only one creator and never removes a competing replacement, even with identical bytes", async () => {
    const f = await saveFixture();
    const prepare = createMapConfigSource(f.directory, f.canonicalConfig.recipe);
    const payload = serializeSwooperMapConfig(f.canonicalConfig);
    const writes = [await prepare(payload, "create"), await prepare(payload, "create")] as const;
    const results = await Promise.all(writes.map((source) => source.write()));
    expect([...results].sort()).toEqual(["exists", "written"]);
    const [winner, loser] = results[0] === "written" ? writes : ([writes[1], writes[0]] as const);
    expect(await loser.rollback()).toEqual({});
    expect(await readFile(f.target, "utf8")).toBe(f.expected.bytes);
    const replacement = join(f.directory, "later");
    await writeFile(replacement, f.expected.bytes);
    await rename(replacement, f.target);
    await expect(winner.rollback()).rejects.toThrow("changed during Save & Deploy");
    expect(await readFile(f.target, "utf8")).toBe(f.expected.bytes);
    expect(await readdir(f.directory)).toEqual([f.filename]);
  });

  it("leaves a competing edit alone when the source changes after preparation", async () => {
    const f = await saveFixture();
    await writeFile(f.target, f.expected.bytes);
    const prepare = createMapConfigSource(f.directory, f.canonicalConfig.recipe);
    const transaction = await prepare(
      serializeSwooperMapConfig(f.canonicalConfig),
      current(f.canonicalConfig).startingCopy
    );
    await writeFile(f.target, "concurrent");
    await expect(transaction.write()).rejects.toThrow("changed during Save & Deploy");
    await expect(transaction.rollback()).resolves.toEqual({});
    expect(await readFile(f.target, "utf8")).toBe("concurrent");
    expect(await readdir(f.directory)).toEqual([f.filename]);
  });

  it("does not create a missing catalog", async () => {
    const f = await saveFixture();
    await rm(f.directory, { recursive: true });
    await expect(f.ports.prepareSource(current(f.canonicalConfig))).rejects.toThrow();
    await expect(stat(f.directory)).rejects.toMatchObject({ code: "ENOENT" });
  });
  it.each(["file", "directory"])("never follows a redirected %s", async (kind) => {
    const f = await saveFixture();
    const other = join(f.root, "other");
    await mkdir(other);
    const outside = join(other, f.filename);
    await writeFile(outside, "not the catalog");
    if (kind === "file") {
      await symlink(outside, f.target);
    } else {
      await rm(f.directory, { recursive: true });
      await symlink(other, f.directory);
    }
    await expect(f.ports.prepareSource(current(f.canonicalConfig))).rejects.toThrow();
    expect(await readFile(outside, "utf8")).toBe("not the catalog");
  });
});

// Exercise the gap after the final read. Route each intervention only to
// this fixture's source and require the real move to have completed once.
async function atDisplacement(
  target: string,
  operation: () => Promise<unknown>,
  before: () => void,
  after?: () => void
) {
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  let held = "";
  let moves = 0;
  const move = vi.mocked(fs.renameSync).mockImplementation((from, to) => {
    if (from !== target) return actual.renameSync(from, to);
    before();
    actual.renameSync(from, to);
    held = String(to);
    after?.();
    moves++;
  });
  try {
    await expect(operation()).rejects.toThrow();
    expect(moves).toBe(1);
    return held;
  } finally {
    move.mockReset();
  }
}

describe("source displacement", () => {
  for (const action of ["publish Current", "restore Current", "undo Create"] as const) {
    async function prepare() {
      const f = await saveFixture();
      const edit = { ...f.canonicalConfig, name: "My edit" };
      if (action !== "undo Create") await writeFile(f.target, f.expected.bytes);
      const source = await f.ports.prepareSource(
        action === "undo Create"
          ? { intent: "create", canonicalConfig: edit }
          : current(edit, f.canonicalConfig)
      );
      if (action !== "publish Current") expect(await source.write()).toBe("written");
      const operate = action === "publish Current" ? source.write : source.rollback;
      return { ...f, operate };
    }

    it.each(["replacement", "identical bytes", "in-place edit", "mode change"])(
      action + " preserves a late %s",
      async (kind) => {
        const f = await prepare();
        const incoming = join(f.root, "editor");
        const content = await readFile(f.target);
        await writeFile(incoming, kind === "identical bytes" ? content : "editor");
        const peer = kind === "in-place edit" || kind === "mode change" ? f.target : incoming;
        const ino = (await stat(peer)).ino;
        const held = await atDisplacement(f.target, f.operate, () => {
          if (kind === "in-place edit") fs.writeFileSync(f.target, "editor");
          else if (kind === "mode change") fs.chmodSync(f.target, 0o400);
          else fs.renameSync(incoming, f.target);
        });
        const info = await stat(f.target);
        expect(info.ino).toBe(ino);
        if (kind === "mode change") expect(info.mode & 0o777).toBe(0o400);
        expect(await readFile(f.target)).toEqual(
          kind === "identical bytes" || kind === "mode change" ? content : Buffer.from("editor")
        );
        expect(fs.existsSync(held)).toBe(false);
        expect(await readdir(f.directory)).toEqual([f.filename]);
      }
    );

    it.each([true, false])(
      action + " never replaces a new occupant (late edit %s)",
      async (late) => {
        const f = await prepare();
        const incoming = join(f.root, "editor");
        await writeFile(incoming, "displaced", { mode: 0o600 });
        const prior = late ? incoming : f.target;
        const bytes = await readFile(prior);
        const { ino, mode } = await stat(prior);
        const successor = join(f.root, "successor");
        await writeFile(successor, "occupant");
        const owner = await stat(successor);
        const held = await atDisplacement(
          f.target,
          f.operate,
          () => {
            if (late) fs.renameSync(incoming, f.target);
          },
          () => fs.renameSync(successor, f.target)
        );
        expect(await stat(f.target)).toMatchObject({ ino: owner.ino, nlink: 1 });
        expect(await readFile(f.target, "utf8")).toBe("occupant");
        expect(held).toContain(join(f.directory, ".save-" + f.canonicalConfig.id + "-"));
        expect(await stat(held)).toMatchObject({ ino, mode, nlink: 1 });
        expect(await readFile(held)).toEqual(bytes);
      }
    );
  }

  it.each(["unsupported", "publication", "recovery"])(
    "fails safely when linking fails during %s",
    async (stage) => {
      const f = await saveFixture();
      await writeFile(f.target, f.expected.bytes, { mode: 0o600 });
      const prior = await stat(f.target);
      const source = await f.ports.prepareSource(current(f.canonicalConfig));
      const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
      const attempts: string[] = [];
      const links = vi.mocked(fs.linkSync).mockImplementation((from, to) => {
        if (!String(from).startsWith(f.directory + "/.save-")) return actual.linkSync(from, to);
        if (stage === "unsupported") {
          attempts.push("probe");
          throw new Error("links unsupported");
        }
        if (to !== f.target) return actual.linkSync(from, to);
        const restore = String(from).endsWith("/previous");
        attempts.push(restore ? "restore" : "publish");
        if (!restore || stage === "recovery") throw new Error("link failed");
        actual.linkSync(from, to);
      });
      try {
        await expect(source.write()).rejects.toThrow(/links unsupported|link failed/);
      } finally {
        links.mockReset();
      }
      expect(attempts).toEqual(stage === "unsupported" ? ["probe"] : ["publish", "restore"]);
      const entries = await readdir(f.directory);
      expect(entries).toHaveLength(1);
      const kept = stage === "recovery" ? join(f.directory, entries[0]!, "previous") : f.target;
      expect(await stat(kept)).toMatchObject({ ino: prior.ino, mode: prior.mode, nlink: 1 });
      expect(await readFile(kept, "utf8")).toBe(f.expected.bytes);
      if (stage === "unsupported") expect((await stat(f.target)).ctimeMs).toBe(prior.ctimeMs);
    }
  );

  it.each(["symlink", "directory"])(
    "keeps a displaced %s without following or deleting it",
    async (kind) => {
      const f = await saveFixture();
      await writeFile(f.target, f.expected.bytes);
      const source = await f.ports.prepareSource(current(f.canonicalConfig));
      const outside = join(f.root, "other");
      await writeFile(outside, "keep");
      const held = await atDisplacement(f.target, source.write, () => {
        fs.unlinkSync(f.target);
        if (kind === "symlink") fs.symlinkSync(outside, f.target);
        else {
          fs.mkdirSync(f.target);
          fs.writeFileSync(join(f.target, "keep"), "directory content");
        }
      });
      expect(fs.existsSync(f.target)).toBe(false);
      if (kind === "symlink") expect(fs.readlinkSync(held)).toBe(outside);
      else expect(await readFile(join(held, "keep"), "utf8")).toBe("directory content");
      expect(await readFile(outside, "utf8")).toBe("keep");
    }
  );
});
