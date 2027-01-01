import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { copyDirectoryRecursive } from "@civ7/plugin-files";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  compareInstalledFiles,
  deployMod,
  installStagedMod,
  listMods,
  observeIdleInstallation,
  stageMod,
  tryAcquireInstallation,
} from "../../src/index.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    mkdirSync: vi.fn(fs.mkdirSync),
    mkdtempSync: vi.fn(fs.mkdtempSync),
    renameSync: vi.fn(fs.renameSync),
    rmSync: vi.fn(fs.rmSync),
    writeFileSync: vi.fn(fs.writeFileSync),
  };
});

vi.mock("@civ7/plugin-files", { spy: true });

const modId = "test_mod";
let root: string;
let modsDir: string;
let target: string;
let inputDir: string;

beforeEach(() => {
  root = fs.mkdtempSync(join(tmpdir(), "civ7-mod-install-"));
  modsDir = join(root, "Mods");
  target = join(modsDir, modId);
  inputDir = join(root, "built");
  fs.mkdirSync(target, { recursive: true });
  fs.mkdirSync(join(inputDir, "maps"), { recursive: true });
  fs.writeFileSync(join(target, "previous"), "installed");
  fs.writeFileSync(join(modsDir, "untouched"), "other");
  fs.writeFileSync(join(inputDir, "mod.xml"), "payload");
  fs.writeFileSync(join(inputDir, "maps", "map.js"), "script");
});

afterEach(() => {
  vi.resetAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

function install() {
  return deployMod({ inputDir, modsDir, modId });
}

describe("separate build and install", () => {
  const selection = { modId, mode: "release" };
  const plan = {
    files: [
      { relativePath: "mod.xml", content: "registration" },
      { relativePath: "maps/map.js", content: "first" },
      { relativePath: "maps/other.js", content: "second" },
    ],
    exclusiveSets: [{ relativeDir: "maps", fileExtension: ".js" }],
  };

  test("binds the entire package to the requested destination and mode", async () => {
    await stageMod(inputDir, plan, selection);
    const deploy = () => installStagedMod({ inputDir, modsDir, selection });
    for (const change of [{ modId: "sibling" }, { mode: "draft" }]) {
      expect(() =>
        installStagedMod({ inputDir, modsDir, selection: { ...selection, ...change } })
      ).toThrow("does not match the requested deployment");
    }
    fs.writeFileSync(join(inputDir, "maps/other.js"), "edited");
    expect(deploy).toThrow("does not match the expected files");
    expect(fs.readFileSync(join(target, "previous"), "utf8")).toBe("installed");
    expect(fs.existsSync(join(modsDir, "sibling"))).toBe(false);

    await stageMod(inputDir, plan, selection);
    expect(deploy().filesCopied).toBe(3);
    expect(fs.readFileSync(join(target, "maps/other.js"), "utf8")).toBe("second");
    fs.writeFileSync(inputDir + ".json", JSON.stringify(selection));
    expect(deploy).toThrow("Invalid catalog inventory");
    expect(fs.readFileSync(join(target, "maps/map.js"), "utf8")).toBe("first");
  });

  test("refuses undeclared directories and aliased evidence", async () => {
    const unused = join(inputDir, "unused");
    fs.mkdirSync(unused);
    await expect(stageMod(inputDir, plan, selection)).rejects.toThrow("Unexpected mod output");
    expect(fs.existsSync(inputDir + ".json")).toBe(false);
    fs.rmdirSync(unused);
    await stageMod(inputDir, plan, selection);
    fs.linkSync(inputDir + ".json", join(root, "alias"));
    expect(() => installStagedMod({ inputDir, modsDir, selection })).toThrow(
      "regular mod inventory"
    );
    expect(fs.readFileSync(join(target, "previous"), "utf8")).toBe("installed");
  });
});

describe("registered script under a claim", () => {
  const registration = {
    modId,
    scriptPath: "maps/map.js",
    uiPaths: ["shell.js"],
    files: [{ relativePath: "mod.xml", content: "payload" }],
  };
  function fixture() {
    fs.writeFileSync(join(inputDir, "shell.js"), "ui");
    install();
    const claim = tryAcquireInstallation(modsDir)!;
    const binding = claim.bindScript(registration);
    if (binding.status !== "ready") throw new Error("Expected a registered script");
    const script = join(target, "maps/map.js");
    const staged = join(root, "draft");
    fs.mkdirSync(join(staged, "maps"), { recursive: true });
    fs.writeFileSync(join(staged, "maps/map.js"), "next");
    const draft = { inputDir: staged, sha256: createHash("sha256").update("next").digest("hex") };
    return { claim, binding, script, draft };
  }

  test("promotes one script once without replacing its host or UI", () => {
    const { claim, binding, script, draft } = fixture();
    try {
      expect(claim.bindScript({ ...registration, modId: "absent" }).status).toBe("missing");
      expect(claim.bindScript({ ...registration, modId: "../built" }).status).toBe("mismatch");
      expect(claim.bindScript({ ...registration, scriptPath: "shell.js" }).status).toBe("mismatch");
      const ui = join(target, "shell.js");
      const prior = fs.statSync(ui);
      expect(binding.replace(draft)).toBe(fs.realpathSync.native(target));
      binding.assertCurrent();
      expect(fs.statSync(ui).ino).toEqual(prior.ino);
      expect(fs.readFileSync(script, "utf8")).toBe("next");
      expect(() => binding.replace(draft)).toThrow("already promoted");
      fs.renameSync(ui, ui + ".old");
      fs.writeFileSync(ui, "ui");
      fs.unlinkSync(ui + ".old");
      expect(() => binding.assertCurrent()).toThrow("registration changed");
    } finally {
      claim.release();
    }
    expect(() => binding.assertCurrent()).toThrow();
  });

  test.each([
    "changed",
    "extra",
    "empty folder",
    "empty script",
    "link",
    "hardlink",
    "missing",
    "empty UI",
    "replaced UI",
    "staged",
    "rename",
  ])("refuses %s without replacing the host", (fault) => {
    const { claim, binding, script, draft } = fixture();
    try {
      if (fault === "changed") fs.writeFileSync(join(target, "mod.xml"), "changed");
      if (fault === "extra") fs.writeFileSync(join(target, "other"), "extra");
      if (fault === "empty folder") fs.mkdirSync(join(target, "extra"));
      if (fault === "empty script") fs.writeFileSync(script, "");
      if (fault === "missing" || fault === "link") fs.unlinkSync(script);
      if (fault === "link") fs.symlinkSync(join(inputDir, "maps/map.js"), script);
      if (fault === "hardlink") fs.linkSync(script, join(root, "alias"));
      if (fault === "empty UI") fs.writeFileSync(join(target, "shell.js"), "");
      if (fault === "replaced UI") fs.writeFileSync(join(target, "shell.js"), "new UI");
      if (fault === "staged") fs.writeFileSync(join(draft.inputDir, "maps/map.js"), "wrong");
      if (fault === "rename")
        vi.mocked(fs.renameSync).mockImplementationOnce(() => {
          throw new Error("rename failed");
        });
      expect(() => binding.replace(draft)).toThrow();
      if (fs.existsSync(script)) expect(fs.readFileSync(script, "utf8")).not.toBe("next");
      expect(fs.readFileSync(join(inputDir, "maps/map.js"), "utf8")).toBe("script");
    } finally {
      claim.release();
    }
  });
});

describe("read-only installation comparison", () => {
  const files = [
    { relativePath: "mod.xml", content: "menu" },
    { relativePath: "maps/a.js", content: "saved" },
    { relativePath: "maps/b.js", content: new Uint8Array([0, 255]) },
  ];

  function catalog() {
    fs.unlinkSync(join(target, "previous"));
    fs.mkdirSync(join(target, "maps"));
    for (const file of files) fs.writeFileSync(join(target, file.relativePath), file.content);
    const { dev, ino } = fs.statSync(modsDir, { bigint: true });
    const binding = { directory: modsDir, path: fs.realpathSync.native(modsDir), dev, ino };
    function check(assertFresh: () => undefined = () => undefined) {
      return compareInstalledFiles(binding, { modId, files, assertFresh });
    }
    return { binding, check, sibling: join(target, "maps/b.js") };
  }

  test("checks all bytes, missing and extra paths, and a restored catalog", () => {
    const { check, sibling } = catalog();
    expect(check()).toBe("matches");
    fs.writeFileSync(sibling, new Uint8Array([0, 254]));
    expect(check()).toBe("differs");
    expect(fs.readFileSync(join(target, "maps/a.js"), "utf8")).toBe("saved");
    fs.writeFileSync(sibling, files[2].content);
    expect(check()).toBe("matches");
    const menu = join(target, "mod.xml");
    fs.renameSync(menu, join(target, "old.xml"));
    expect(check()).toBe("differs");
    fs.writeFileSync(menu, "menu");
    expect(check()).toBe("differs");
    fs.unlinkSync(sibling);
    fs.unlinkSync(join(target, "old.xml"));
    expect(check()).toBe("differs");
  });

  test("never takes even a transient claim or stages files, including on absence", () => {
    const { binding, check } = catalog();
    for (const expected of ["matches", "differs", "unavailable"]) {
      if (expected === "differs") fs.rmSync(target, { recursive: true });
      if (expected === "unavailable") fs.rmSync(modsDir, { recursive: true });
      vi.clearAllMocks();
      if (expected === "unavailable") expect(() => observeIdleInstallation(binding)).toThrow();
      else observeIdleInstallation(binding)();
      expect(check()).toBe(expected);
      for (const write of [
        fs.mkdirSync,
        fs.mkdtempSync,
        fs.renameSync,
        fs.writeFileSync,
        fs.rmSync,
      ]) {
        expect(write).not.toHaveBeenCalled();
      }
    }
    expect(fs.existsSync(modsDir)).toBe(false);
  });

  test("refuses the physical installation's existing lock without disturbing it", () => {
    const { binding, check } = catalog();
    const alias = join(root, "alias");
    fs.symlinkSync(modsDir, alias, "dir");
    const recheck = observeIdleInstallation(binding);
    const claim = tryAcquireInstallation(alias);
    if (!claim) throw new Error("Expected a claim.");
    const fresh = vi.fn(() => undefined);
    expect(() => observeIdleInstallation(binding)).toThrow();
    expect(recheck).toThrow();
    expect(check(fresh)).toBe("unavailable");
    expect(fresh).not.toHaveBeenCalled();
    claim.assertOwned();
    claim.release();
    observeIdleInstallation(binding)();
    expect(check()).toBe("matches");
  });

  test("rejects a provisional read even after the writer rolled back and released", async () => {
    const { binding, check } = catalog();
    const source = join(inputDir, "mod.xml");
    const recheck = observeIdleInstallation(binding);
    const owner = acquire();
    try {
      fs.writeFileSync(source, "provisional");
      expect(await fs.promises.readFile(source, "utf8")).toBe("provisional");
      fs.writeFileSync(source, "payload");
    } finally {
      owner.release();
    }
    expect(fs.readFileSync(source, "utf8")).toBe("payload");
    expect(check()).toBe("matches");
    observeIdleInstallation(binding)();
    expect(recheck).toThrow(/changed/);
  });

  test("retains the Mods revision as well as the claim parent's revision", () => {
    const { binding } = catalog();
    const recheck = observeIdleInstallation(binding);
    fs.mkdirSync(join(modsDir, "other-mod"));
    expect(recheck).toThrow(/changed/);
  });

  test.each(["symlink", "hardlink", "directory", "target"])(
    "rejects a %s even with matching content",
    (kind) => {
      const { check, sibling } = catalog();
      const original =
        kind === "target" ? target : kind === "directory" ? dirname(sibling) : sibling;
      const other = join(root, "moved");
      fs.renameSync(original, other);
      if (kind === "hardlink") fs.linkSync(other, original);
      else fs.symlinkSync(other, original, original === sibling ? "file" : "dir");
      expect(check()).toBe("unavailable");
    }
  );

  test("a replacement at the same Mods path cannot inherit its predecessor's binding", () => {
    const { binding, check } = catalog();
    fs.renameSync(modsDir, join(root, "old"));
    fs.mkdirSync(modsDir);
    expect(() => observeIdleInstallation(binding)).toThrow();
    expect(check()).toBe("unavailable");
  });

  test("checks the bound alias again after source revalidation", () => {
    const { binding, check } = catalog();
    const alias = join(root, "alias");
    fs.symlinkSync(modsDir, alias, "dir");
    binding.directory = alias;
    const recheck = observeIdleInstallation(binding);
    recheck();
    expect(check()).toBe("matches");
    expect(
      check(() => {
        fs.unlinkSync(alias);
        fs.symlinkSync(inputDir, alias, "dir");
        return undefined;
      })
    ).toBe("unavailable");
    expect(recheck).toThrow();
    expect(() => observeIdleInstallation(binding)).toThrow();
  });

  test("observes a claim that appears during the source check", () => {
    const { check } = catalog();
    let owner: ReturnType<typeof acquire> | undefined;
    expect(
      check(() => {
        owner = acquire();
        return undefined;
      })
    ).toBe("unavailable");
    if (!owner) throw new Error("Expected a competing claim.");
    owner.assertOwned();
    owner.release();
  });

  test("refuses changes to a sibling after the first inventory", () => {
    const { check, sibling } = catalog();
    expect(
      check(() => {
        fs.writeFileSync(sibling, new Uint8Array([1, 255]));
        return undefined;
      })
    ).toBe("unavailable");
    expect(check()).toBe("differs");
  });

  test.each([true, false])("revalidates before answering even when matches is %s", (matches) => {
    const { check, sibling } = catalog();
    if (!matches) fs.unlinkSync(sibling);
    const stale = vi.fn(() => {
      throw new Error("stale catalog");
    });
    expect(check(stale)).toBe("unavailable");
    expect(stale.mock.calls).toEqual([[]]);
    const replace = vi.fn(() => {
      fs.renameSync(target, join(root, "old"));
      fs.cpSync(join(root, "old"), target, { recursive: true });
      return undefined;
    });
    expect(check(replace)).toBe("unavailable");
    expect(replace).toHaveBeenCalledTimes(1);
  });
});

function expectPrevious() {
  expect(fs.readdirSync(target)).toEqual(["previous"]);
  expect(fs.readFileSync(join(target, "previous"), "utf8")).toBe("installed");
  expect(fs.readFileSync(join(modsDir, "untouched"), "utf8")).toBe("other");
  expect(fs.readdirSync(root).sort()).toEqual(["Mods", "built"]);
}

function acquire() {
  const claim = tryAcquireInstallation(modsDir);
  if (!claim) throw new Error("Missing installation claim.");
  return claim;
}

const files = [
  { relativePath: "maps/a.js", content: "α" },
  { relativePath: "maps/b.js", content: "β" },
] as const;

function installGenerated() {
  const owner = acquire();
  try {
    return owner.deployFiles({ modId, files });
  } finally {
    owner.release();
  }
}

describe("Installation.deployFiles", () => {
  test("refuses source drift during staging before touching the installed directory", async () => {
    const actual = await vi.importActual<typeof fs>("node:fs");
    const owner = acquire();
    const source = join(inputDir, "mod.xml");
    const original = fs.readFileSync(source);
    const previous = fs.statSync(target).ino;
    const assertFresh = vi.fn(() => {
      if (!fs.readFileSync(source).equals(original)) throw new Error("Source changed");
      return undefined;
    });
    vi.mocked(fs.writeFileSync).mockImplementationOnce((...args) => {
      actual.writeFileSync(...args);
      actual.writeFileSync(source, "changed");
    });
    expect(() => owner.deployFiles({ modId, files, assertFresh })).toThrow("Source changed");
    expect(assertFresh).toHaveBeenCalledTimes(1);
    expect(fs.renameSync).not.toHaveBeenCalled();
    expect(fs.statSync(target).ino).toBe(previous);
    expect(fs.readFileSync(source, "utf8")).toBe("changed");
    owner.release();
    expectPrevious();
  });

  test("checks once under the busy claim without exposing the installer", () => {
    const owner = acquire();
    const assertFresh = vi.fn(() => {
      owner.assertOwned();
      expect(() => owner.release()).toThrow(/busy/);
      expect(() => owner.deployFiles({ modId, files })).toThrow(/busy/);
      expect(fs.renameSync).not.toHaveBeenCalled();
      return undefined;
    });
    expect(owner.deployFiles({ modId, files, assertFresh }).filesCopied).toBe(files.length);
    expect(assertFresh.mock.calls).toEqual([[]]);
    expect(assertFresh.mock.contexts).toEqual([undefined]);
    owner.release();
  });

  test.each(["resolved", "rejected", "false"])("refuses a %s result from untyped code", (kind) => {
    const owner = acquire();
    const assertFresh = () => {
      if (kind === "false") return false;
      return kind === "resolved" ? Promise.resolve() : Promise.reject(new Error("late"));
    };
    // @ts-expect-error Exercise the runtime boundary for callers without type checking.
    expect(() => owner.deployFiles({ modId, files, assertFresh })).toThrow(/synchronously/);
    expect(fs.renameSync).not.toHaveBeenCalled();
    owner.release();
    expectPrevious();
  });

  test.each(["source", "incoming"])(
    "rechecks directory %s after the final registration check",
    (changed) => {
      const owner = acquire();
      try {
        const assertFresh = vi.fn(() => {
          const stage = fs.readdirSync(root).find((name) => name.startsWith(`.civ7-${modId}-`));
          if (!stage) throw new Error("Missing stage");
          const directory = changed === "source" ? inputDir : join(root, stage, "incoming");
          fs.writeFileSync(join(directory, "maps", "map.js"), "drift");
          return undefined;
        });
        expect(() => owner.deploy({ modId, inputDir, assertFresh })).toThrow(/expected files/);
        expect(assertFresh).toHaveBeenCalledTimes(1);
        expect(fs.renameSync).not.toHaveBeenCalled();
      } finally {
        owner.release();
      }
      expectPrevious();
    }
  );

  test("rechecks staged bytes after the final source read", () => {
    const owner = acquire();
    function assertFresh(): undefined {
      const stage = fs.readdirSync(root).find((name) => name.startsWith(`.civ7-${modId}-`));
      if (!stage) throw new Error("Missing stage");
      fs.writeFileSync(join(root, stage, "incoming", "maps", "a.js"), "β");
    }
    expect(() => owner.deployFiles({ modId, files, assertFresh })).toThrow(/expected files/);
    expect(fs.renameSync).not.toHaveBeenCalled();
    owner.release();
    expectPrevious();
  });

  test("refuses claim loss during the source read before moving the old install", async () => {
    const actual = await vi.importActual<typeof fs>("node:fs");
    const owner = acquire();
    const lock = fs.readdirSync(root).find((name) => name.endsWith(".lock"));
    if (!lock) throw new Error("Missing installation lock.");
    const lockPath = join(root, lock);
    function assertFresh(): undefined {
      actual.renameSync(lockPath, join(root, "displaced"));
      fs.mkdirSync(lockPath);
    }
    expect(() => owner.deployFiles({ modId, files, assertFresh })).toThrow(/ownership changed/);
    expect(() => owner.release()).toThrow(/ownership changed/);
    expect(fs.renameSync).not.toHaveBeenCalled();
    expect(fs.readFileSync(join(target, "previous"), "utf8")).toBe("installed");
  });

  test("rechecks the selected Mods alias after the source read", () => {
    const alias = join(root, "alias");
    fs.symlinkSync(modsDir, alias, "dir");
    const owner = tryAcquireInstallation(alias);
    if (!owner) throw new Error("Missing installation claim.");
    function assertFresh(): undefined {
      fs.unlinkSync(alias);
      fs.symlinkSync(inputDir, alias, "dir");
    }
    expect(() => owner.deployFiles({ modId, files, assertFresh })).toThrow(
      /Mods directory changed/
    );
    expect(fs.renameSync).not.toHaveBeenCalled();
    expect(fs.existsSync(join(inputDir, modId))).toBe(false);
    owner.release();
    fs.unlinkSync(alias);
    expectPrevious();
  });

  test("restores on failed promotion without consulting the owner again", async () => {
    const actual = await vi.importActual<typeof fs>("node:fs");
    const owner = acquire();
    const assertFresh = vi.fn(() => undefined);
    vi.mocked(fs.renameSync)
      .mockImplementationOnce(actual.renameSync)
      .mockImplementationOnce(() => {
        throw new Error("promotion failed");
      });
    expect(() => owner.deployFiles({ modId, files, assertFresh })).toThrow("promotion failed");
    expect(assertFresh).toHaveBeenCalledTimes(1);
    owner.release();
    expectPrevious();
  });

  test("writes one private snapshot under the same synchronous claim", async () => {
    const actual = await vi.importActual<typeof fs>("node:fs");
    const owner = acquire();
    const bytes = new Uint8Array([99, 0, 128, 255]).subarray(1);
    const binary = { relativePath: "data/nested/map.bin", content: bytes };
    vi.mocked(fs.writeFileSync).mockImplementationOnce((file, data, options) => {
      expect(String(file)).toContain("incoming");
      expect(fs.readdirSync(modsDir).sort()).toEqual([modId, "untouched"]);
      expect(() => owner.deploy({ inputDir, modId })).toThrow(/busy/);
      expect(() => owner.release()).toThrow(/busy/);
      bytes.fill(7);
      binary.relativePath = "../other";
      actual.writeFileSync(file, data, options);
    });
    expect(owner.deployFiles({ modId, files: [...files, binary] })).toEqual({
      modsDir,
      targetDir: target,
      filesCopied: 3,
    });
    owner.release();
    expect(() => owner.deployFiles({ modId, files })).toThrow(/released/);
    expect(copyDirectoryRecursive).not.toHaveBeenCalled();
    expect(fs.readdirSync(target).sort()).toEqual(["data", "maps"]);
    for (const file of files) {
      expect(fs.readFileSync(join(target, file.relativePath), "utf8")).toBe(file.content);
    }
    expect(fs.readFileSync(join(target, "data/nested/map.bin"))).toEqual(
      Buffer.from([0, 128, 255])
    );
    expect(fs.readFileSync(join(modsDir, "untouched"), "utf8")).toBe("other");
    expect(fs.readdirSync(root).sort()).toEqual(["Mods", "built"]);
  });

  test.each([
    { paths: [] },
    { paths: ["ok", "../escape"] },
    { paths: ["maps/../escape"] },
    { paths: ["/absolute"] },
    { paths: ["C:/absolute"] },
    { paths: ["maps\\a.js"] },
    { paths: ["maps/a.js", "maps/a.js"] },
    { paths: ["maps/a.js", "maps"] },
  ])("refuses $paths before staging", ({ paths }) => {
    const owner = acquire();
    vi.mocked(fs.mkdtempSync).mockClear();
    const invalid = paths.map((relativePath) => ({ relativePath, content: "x" }));
    expect(() => owner.deployFiles({ modId, files: invalid })).toThrow();
    expect(fs.mkdtempSync).not.toHaveBeenCalled();
    owner.release();
    expectPrevious();
  });

  test("checks the final staged bytes even when every write reports success", async () => {
    const actual = await vi.importActual<typeof fs>("node:fs");
    vi.mocked(fs.writeFileSync).mockImplementationOnce((path, _, options) =>
      actual.writeFileSync(path, "β", options)
    );
    expect(installGenerated).toThrow(/expected files: maps\/a.js/);
    expect(fs.renameSync).not.toHaveBeenCalled();
    expectPrevious();
  });

  test("never overwrites a file linked into the next destination", async () => {
    const actual = await vi.importActual<typeof fs>("node:fs");
    const original = join(inputDir, "mod.xml");
    vi.mocked(fs.writeFileSync).mockImplementationOnce((file, data, options) => {
      actual.writeFileSync(file, data, options);
      fs.linkSync(original, join(dirname(String(file)), "b.js"));
    });
    expect(installGenerated).toThrow(/EEXIST/);
    expect(fs.readFileSync(original, "utf8")).toBe("payload");
    expectPrevious();
  });

  test("refuses a redirected parent before writing through it", async () => {
    const actual = await vi.importActual<typeof fs>("node:fs");
    vi.mocked(fs.writeFileSync).mockImplementationOnce((file, data, options) => {
      actual.writeFileSync(file, data, options);
      const maps = dirname(String(file));
      fs.rmSync(maps, { recursive: true });
      fs.symlinkSync(inputDir, maps, "dir");
    });
    expect(installGenerated).toThrow(/staging directory changed/);
    expect(fs.existsSync(join(inputDir, "b.js"))).toBe(false);
    expectPrevious();
  });

  test("cannot promote after the claim changes during staging", async () => {
    const actual = await vi.importActual<typeof fs>("node:fs");
    const owner = acquire();
    const lock = fs.readdirSync(root).find((name) => name.endsWith(".lock"));
    if (!lock) throw new Error("Missing installation lock.");
    vi.mocked(fs.writeFileSync).mockImplementationOnce((...args) => {
      actual.writeFileSync(...args);
      actual.renameSync(join(root, lock), join(root, "displaced"));
      fs.mkdirSync(join(root, lock));
    });
    const assertFresh = vi.fn(() => undefined);
    expect(() => owner.deployFiles({ modId, files, assertFresh })).toThrow(/ownership changed/);
    expect(assertFresh).not.toHaveBeenCalled();
    expect(() => owner.release()).toThrow(/ownership changed/);
    expect(fs.renameSync).not.toHaveBeenCalled();
    expect(fs.readFileSync(join(target, "previous"), "utf8")).toBe("installed");
    expect(fs.existsSync(join(root, lock))).toBe(true);
  });
});

describe("deployMod", () => {
  test("rechecks the physical claim token after copying and before moving the previous install", async () => {
    const actual = await vi.importActual<typeof import("@civ7/plugin-files")>("@civ7/plugin-files");
    const owner = tryAcquireInstallation(modsDir);
    if (!owner) throw new Error("Missing installation claim.");
    const lock = fs.readdirSync(root).find((name) => name.endsWith(".lock"));
    if (!lock) throw new Error("Missing installation lock.");
    const [name] = fs.readdirSync(join(root, lock));
    const token = join(root, lock, name);
    vi.mocked(copyDirectoryRecursive).mockImplementationOnce((...args) => {
      const result = actual.copyDirectoryRecursive(...args);
      fs.renameSync(token, join(root, "displaced"));
      fs.mkdirSync(token);
      return result;
    });
    expect(() => owner.deploy({ inputDir, modId })).toThrow(/ownership changed/);
    expect(() => owner.assertOwned()).toThrow(/ownership changed/);
    expect(() => owner.release()).toThrow(/ownership changed/);
    expect(fs.existsSync(token)).toBe(true);
    expect(fs.readFileSync(join(target, "previous"), "utf8")).toBe("installed");
    expect(fs.renameSync).toHaveBeenCalledTimes(1);
  });

  test("leaves a successor's claim and promoted files intact after losing ownership", () => {
    const owner = tryAcquireInstallation(modsDir);
    if (!owner) throw new Error("Missing installation claim.");
    owner.deploy({ inputDir, modId });
    const lock = fs.readdirSync(root).find((name) => name.endsWith(".lock"));
    if (!lock) throw new Error("Missing installation lock.");
    fs.renameSync(join(root, lock), join(root, "displaced"));
    const successor = tryAcquireInstallation(modsDir);
    if (!successor) throw new Error("Missing successor claim.");
    expect(() => owner.assertOwned()).toThrow();
    expect(() => owner.release()).toThrow();
    successor.assertOwned();
    expect(fs.readFileSync(join(target, "mod.xml"), "utf8")).toBe("payload");
    successor.release();
  });

  test("does not release or reenter the same claim during a copy", async () => {
    const actual = await vi.importActual<typeof import("@civ7/plugin-files")>("@civ7/plugin-files");
    const owner = tryAcquireInstallation(modsDir);
    if (!owner) throw new Error("Missing installation claim.");
    const deploy = () => owner.deploy({ inputDir, modId });
    vi.mocked(copyDirectoryRecursive).mockImplementationOnce((...args) => {
      expect(deploy).toThrow(/busy/);
      expect(() => owner.release()).toThrow(/busy/);
      return actual.copyDirectoryRecursive(...args);
    });
    expect(deploy().filesCopied).toBe(2);
    owner.release();
  });

  test("refuses a parent traversal that selects a different Mods directory through a link", () => {
    const other = join(root, "other");
    fs.mkdirSync(join(other, "nested"), { recursive: true });
    fs.mkdirSync(join(other, "Mods", "unrelated"), { recursive: true });
    fs.symlinkSync(join(other, "nested"), join(root, "alias"), "dir");
    const ambiguous = join(root, "alias") + "/../Mods";
    expect(() => deployMod({ inputDir, modsDir: ambiguous, modId })).toThrow(
      /ambiguous|traversal/i
    );
    expect(() => listMods(ambiguous)).toThrow(/ambiguous|traversal/i);
    expect(fs.readFileSync(join(target, "previous"), "utf8")).toBe("installed");
    expect(fs.readdirSync(join(other, "Mods"))).toEqual(["unrelated"]);
  });

  test.each([true, false])(
    "refuses a retargeted Mods link before promotion (previous %s)",
    async (replace) => {
      if (!replace) fs.rmSync(target, { recursive: true });
      const original =
        await vi.importActual<typeof import("@civ7/plugin-files")>("@civ7/plugin-files");
      const alias = join(root, "linked");
      const other = join(root, "other");
      fs.mkdirSync(other);
      fs.symlinkSync(modsDir, alias, "dir");
      vi.mocked(copyDirectoryRecursive).mockImplementationOnce((...args) => {
        const result = original.copyDirectoryRecursive(...args);
        fs.unlinkSync(alias);
        fs.symlinkSync(other, alias, "dir");
        return result;
      });
      expect(() => deployMod({ inputDir, modId, modsDir: alias })).toThrow(/changed/);
      if (replace) expect(fs.readFileSync(join(target, "previous"), "utf8")).toBe("installed");
      else expect(fs.existsSync(target)).toBe(false);
      expect(fs.readdirSync(other)).toEqual([]);
      expect(fs.readdirSync(root).filter((name) => name.startsWith(".civ7-"))).toEqual([]);
    }
  );

  test("preserves a direct parent override and a stable link", () => {
    const alias = join(root, "linked");
    fs.symlinkSync(modsDir, alias, "dir");
    const override = join(root, "built") + "/../linked";
    expect(listMods(override)).toEqual([modId]);
    const result = deployMod({ inputDir, modsDir: override, modId });
    expect(fs.readFileSync(join(result.targetDir, "mod.xml"), "utf8")).toBe("payload");
    expect(fs.lstatSync(alias).isSymbolicLink()).toBe(true);
  });

  test("restores a previous install that provides the path to Mods", () => {
    const alias = join(target, "linked");
    fs.symlinkSync(modsDir, alias, "dir");
    expect(() => deployMod({ inputDir, modsDir: alias, modId })).toThrow(/changed/);
    expect(fs.readFileSync(join(alias, modId, "previous"), "utf8")).toBe("installed");
    expect(fs.readdirSync(root).sort()).toEqual(["Mods", "built"]);
  });

  test("does not remove the link used to reach the original build", () => {
    const alias = join(target, "build-root");
    fs.symlinkSync(root, alias, "dir");
    const source = join(alias, "built");
    expect(() => deployMod({ inputDir: source, modsDir, modId })).toThrow();
    expect(fs.readFileSync(join(source, "mod.xml"), "utf8")).toBe("payload");
    expect(fs.readFileSync(join(target, "previous"), "utf8")).toBe("installed");
    expect(fs.readdirSync(root).sort()).toEqual(["Mods", "built"]);
  });

  test("refuses a different physical Mods parent for an initial install", async () => {
    fs.rmSync(target, { recursive: true });
    const original =
      await vi.importActual<typeof import("@civ7/plugin-files")>("@civ7/plugin-files");
    const moved = join(root, "original");
    vi.mocked(copyDirectoryRecursive).mockImplementationOnce((...args) => {
      const result = original.copyDirectoryRecursive(...args);
      fs.renameSync(modsDir, moved);
      fs.mkdirSync(modsDir);
      return result;
    });
    expect(install).toThrow(/changed/);
    expect(fs.readdirSync(modsDir)).toEqual([]);
    expect(fs.readdirSync(moved)).toEqual(["untouched"]);
    expect(fs.readdirSync(root).sort()).toEqual(["Mods", "built", "original"]);
  });

  test("replaces one whole mod and leaves its neighbors untouched", () => {
    expect(install()).toEqual({ modsDir, targetDir: target, filesCopied: 2 });
    expect(fs.readdirSync(target).sort()).toEqual(["maps", "mod.xml"]);
    expect(fs.readFileSync(join(target, "maps", "map.js"), "utf8")).toBe("script");
    expect(fs.readFileSync(join(modsDir, "untouched"), "utf8")).toBe("other");
    expect(fs.readdirSync(root).sort()).toEqual(["Mods", "built"]);
  });

  test("leaves no partial first installation", () => {
    fs.rmSync(target, { recursive: true });
    fs.symlinkSync("missing", join(inputDir, "broken"));
    expect(install).toThrow();
    expect(fs.existsSync(target)).toBe(false);
    expect(fs.readdirSync(modsDir)).toEqual(["untouched"]);
    expect(fs.readdirSync(root).sort()).toEqual(["Mods", "built"]);
  });

  test("rejects a missing source or invalid identity before writing", () => {
    expect(() => deployMod({ inputDir, modsDir, modId: "../outside" })).toThrow();
    expect(() => deployMod({ inputDir, modsDir: "", modId })).toThrow(/Mods directory/);
    expect(() => deployMod({ inputDir: join(root, "missing"), modsDir, modId })).toThrow();
    expectPrevious();
  });

  test("rejects a skipped link before replacing a working install", () => {
    fs.symlinkSync("mod.xml", join(inputDir, "another.xml"));
    expect(install).toThrow();
    expectPrevious();
  });

  test("will not replace a working install with an empty tree", () => {
    fs.rmSync(inputDir, { recursive: true });
    fs.mkdirSync(inputDir);
    expect(install).toThrow();
    expectPrevious();
  });

  test("rejects an incomplete copy even after a file was copied", async () => {
    const actual = await vi.importActual<typeof import("@civ7/plugin-files")>("@civ7/plugin-files");
    let attempted = 0;
    vi.mocked(copyDirectoryRecursive).mockImplementationOnce((from, to, opts) =>
      actual.copyDirectoryRecursive(from, to, {
        ...opts,
        filter: (rel, entry) => {
          if (++attempted === 2) throw new Error("disk full");
          return opts?.filter?.(rel, entry) ?? true;
        },
      })
    );
    expect(install).toThrow(/incomplete/i);
    expect(attempted).toBe(2);
    expectPrevious();
  });

  describe.each([true, false])("caller supplied snapshot: %s", (explicit) => {
    test.each([
      "changed",
      "extra",
      "missing",
      "symlink",
      "hardlink",
      "linked directory",
      "linked root",
    ])("rejects a successful copy with a %s staging entry before promotion", async (fault) => {
      const actual =
        await vi.importActual<typeof import("@civ7/plugin-files")>("@civ7/plugin-files");
      const bytes = Buffer.from([0, 128, 255, 0]);
      fs.writeFileSync(join(inputDir, "mod.xml"), bytes);
      const expectedFiles = explicit
        ? [
            { path: "mod.xml", sha256: createHash("sha256").update(bytes).digest("hex") },
            { path: "maps/map.js", sha256: createHash("sha256").update("script").digest("hex") },
          ]
        : undefined;
      vi.mocked(copyDirectoryRecursive).mockImplementationOnce((from, to, options) => {
        const result = actual.copyDirectoryRecursive(from, to, options);
        const file = join(to, "mod.xml");
        switch (fault) {
          case "changed":
            fs.writeFileSync(file, Buffer.from([0, 129, 255, 0]));
            break;
          case "extra":
            fs.writeFileSync(join(to, "maps", "old.js"), "extra");
            break;
          case "missing":
            fs.unlinkSync(file);
            break;
          case "symlink":
            fs.unlinkSync(file);
            fs.symlinkSync(join(from, "mod.xml"), file);
            break;
          case "hardlink":
            fs.unlinkSync(file);
            fs.linkSync(join(from, "mod.xml"), file);
            break;
          case "linked directory":
            fs.rmSync(join(to, "maps"), { recursive: true });
            fs.symlinkSync(join(from, "maps"), join(to, "maps"), "dir");
            break;
          case "linked root":
            fs.rmSync(to, { recursive: true });
            fs.symlinkSync(from, to, "dir");
            break;
        }
        return result;
      });
      expect(() => deployMod({ inputDir, modsDir, modId, expectedFiles })).toThrow();
      expect(copyDirectoryRecursive).toHaveReturnedWith({
        copiedFiles: 2,
        errors: 0,
        skippedEntries: 0,
      });
      expect(fs.renameSync).not.toHaveBeenCalled();
      expect(fs.readFileSync(join(inputDir, "mod.xml"))).toEqual(bytes);
      expectPrevious();

      // Retry the same request without the one-shot copy fault.
      deployMod({ inputDir, modsDir, modId, expectedFiles });
      expect(fs.readdirSync(target).sort()).toEqual(["maps", "mod.xml"]);
      expect(fs.readFileSync(join(target, "mod.xml"))).toEqual(bytes);
      expect(fs.readFileSync(join(modsDir, "untouched"), "utf8")).toBe("other");
    });
  });

  test.each([true, false])(
    "leaves a competing installation untouched (previous: %s)",
    async (installed) => {
      const actual =
        await vi.importActual<typeof import("@civ7/plugin-files")>("@civ7/plugin-files");
      if (!installed) fs.rmSync(target, { recursive: true });
      vi.mocked(copyDirectoryRecursive).mockImplementationOnce((from, to, options) => {
        const result = actual.copyDirectoryRecursive(from, to, options);
        if (installed) fs.renameSync(target, join(root, "old"));
        fs.mkdirSync(target);
        fs.writeFileSync(join(target, "concurrent"), "keep");
        return result;
      });
      expect(install).toThrow(/changed/);
      expect(fs.readFileSync(join(target, "concurrent"), "utf8")).toBe("keep");
      if (installed)
        expect(fs.readFileSync(join(root, "old", "previous"), "utf8")).toBe("installed");
      expect(fs.readdirSync(root).filter((name) => name.includes(modId))).toEqual([]);
    }
  );

  test("does not create a missing destination inside the input", () => {
    const nested = join(inputDir, "new", "Mods");
    expect(() => deployMod({ inputDir, modsDir: nested, modId })).toThrow(/overlap/);
    expect(fs.readdirSync(inputDir).sort()).toEqual(["maps", "mod.xml"]);
    expectPrevious();
  });

  test.each([install, installGenerated])(
    "restores the old directory when %s promotion fails",
    async (deploy) => {
      const actual = await vi.importActual<typeof fs>("node:fs");
      vi.mocked(fs.renameSync)
        .mockImplementationOnce(actual.renameSync)
        .mockImplementationOnce(() => {
          throw new Error("promotion failed");
        });
      expect(deploy).toThrow("promotion failed");
      expectPrevious();
    }
  );

  test.each(["Mods", "claim"])("keeps the backup if %s moves before promotion", async (kind) => {
    const actual = await vi.importActual<typeof fs>("node:fs");
    vi.mocked(fs.renameSync).mockImplementationOnce((from, to) => {
      actual.renameSync(from, to);
      const lock = fs.readdirSync(root).find((name) => name.endsWith(".lock"));
      if (!lock) throw new Error("Missing installation lock.");
      const displaced = kind === "Mods" ? modsDir : join(root, lock);
      actual.renameSync(displaced, join(root, "displaced"));
      fs.mkdirSync(displaced);
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(install).toThrow(/Recover it from .*previous/);
      expect(warn).toHaveBeenCalledTimes(kind === "claim" ? 1 : 0);
    } finally {
      warn.mockRestore();
    }
    expect(fs.existsSync(target)).toBe(false);
    const backup = fs.readdirSync(root).find((name) => name.includes(modId));
    expect(fs.readFileSync(join(root, backup!, "previous", "previous"), "utf8")).toBe("installed");
  });

  test.each([install, installGenerated])(
    "keeps the backup available if another install appears during %s recovery",
    async (deploy) => {
      const actual = await vi.importActual<typeof fs>("node:fs");
      vi.mocked(fs.renameSync)
        .mockImplementationOnce(actual.renameSync)
        .mockImplementationOnce(() => {
          fs.mkdirSync(target);
          fs.writeFileSync(join(target, "concurrent"), "keep");
          throw new Error("occupied");
        });
      // The competing directory must never be recursively removed during rollback.
      expect(deploy).toThrow(/previous/);
      expect(fs.readFileSync(join(target, "concurrent"), "utf8")).toBe("keep");
      const backup = fs.readdirSync(root).find((name) => name.includes(modId));
      expect(fs.readFileSync(join(root, backup!, "previous", "previous"), "utf8")).toBe(
        "installed"
      );
    }
  );

  test("does not turn a completed install into a failure when backup cleanup fails", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      vi.mocked(fs.rmSync).mockImplementationOnce(() => {
        throw new Error("busy");
      });
      expect(install().filesCopied).toBe(2);
      expect(fs.readFileSync(join(target, "mod.xml"), "utf8")).toBe("payload");
      expect(warn).toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  test("compares the staged files with the caller's original snapshot before promotion", () => {
    const digest = (value: string) => createHash("sha256").update(value).digest("hex");
    const expectedFiles = [
      { path: "mod.xml", sha256: digest("payload") },
      { path: "maps/map.js", sha256: digest("script") },
    ];
    fs.writeFileSync(join(inputDir, "mod.xml"), "different");
    expect(() => deployMod({ inputDir, modsDir, modId, expectedFiles })).toThrow();
    expectPrevious();
    fs.writeFileSync(join(inputDir, "mod.xml"), "payload");
    expect(() =>
      deployMod({ inputDir, modsDir, modId, expectedFiles: expectedFiles.slice(1) })
    ).toThrow();
    expectPrevious();
    fs.rmSync(join(inputDir, "maps", "map.js"));
    expect(() => deployMod({ inputDir, modsDir, modId, expectedFiles })).toThrow();
    expectPrevious();
  });

  test("refuses aliasing and nested sources without modifying them", () => {
    const alias = join(root, "link");
    fs.symlinkSync(modsDir, alias, "dir");
    expect(() => deployMod({ inputDir: target, modsDir: alias, modId })).toThrow();
    fs.rmSync(alias);
    expect(() => deployMod({ inputDir: root, modsDir, modId })).toThrow();
    expect(() => deployMod({ inputDir: modsDir, modsDir, modId })).toThrow();
    const child = join(target, "nested");
    fs.mkdirSync(child);
    fs.writeFileSync(join(child, "keep"), "nested");
    expect(() => deployMod({ inputDir: child, modsDir, modId })).toThrow();
    expect(fs.readFileSync(join(child, "keep"), "utf8")).toBe("nested");
    fs.rmSync(child, { recursive: true });
    expectPrevious();
  });

  test("keeps a dangling link at the target untouched", () => {
    fs.rmSync(target, { recursive: true });
    fs.symlinkSync("missing", target, "dir");
    expect(install).toThrow();
    expect(fs.readlinkSync(target)).toBe("missing");
  });

  test("will not replace a file or linked target", () => {
    fs.rmSync(target, { recursive: true });
    fs.writeFileSync(target, "not a mod");
    expect(install).toThrow();
    expect(fs.readFileSync(target, "utf8")).toBe("not a mod");
    fs.rmSync(target);
    fs.symlinkSync(inputDir, target, "dir");
    expect(install).toThrow();
    expect(fs.lstatSync(target).isSymbolicLink()).toBe(true);
  });
});
