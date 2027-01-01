import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { deployMod, listMods, readInstalledMod, tryAcquireInstallation } from "../../src/index.js";

function fixture() {
  const root = fs.mkdtempSync(join(tmpdir(), "install-owner-"));
  onTestFinished(() => fs.rmSync(root, { recursive: true, force: true }));
  const modsDir = join(root, "Mods");
  const alias = join(root, "alias");
  const inputDir = join(root, "build");
  fs.mkdirSync(inputDir);
  fs.writeFileSync(join(inputDir, "content"), "one");
  fs.mkdirSync(modsDir);
  fs.symlinkSync(modsDir, alias, "dir");
  const owner = tryAcquireInstallation(alias);
  if (!owner) throw new Error("Missing first owner");
  return { root, modsDir, alias, owner, options: { inputDir, modId: "example" } };
}

test("only the current owner can install, including through a directory alias", () => {
  const { modsDir, owner, options } = fixture();
  const standalone = () => deployMod({ ...options, modsDir });
  expect(standalone).toThrow(/Another operation owns/);
  expect(listMods(modsDir)).toEqual([]);
  const receipt = owner.deploy(options);
  const installed = join(receipt.targetDir, "content");
  fs.writeFileSync(join(options.inputDir, "content"), "two");
  expect(standalone).toThrow(/Another operation owns/);
  expect(fs.readFileSync(installed, "utf8")).toBe("one");
  owner.release();
  expect(() => owner.deploy(options)).toThrow(/released/);
  expect(standalone().filesCopied).toBe(1);
  expect(fs.readFileSync(installed, "utf8")).toBe("two");
});

test.each(["link", "directory"])("refuses a changed %s between claim and deployment", (kind) => {
  const { root, modsDir, alias, owner, options } = fixture();
  const other = join(root, "other");
  if (kind === "link") {
    fs.mkdirSync(other);
    fs.unlinkSync(alias);
    fs.symlinkSync(other, alias, "dir");
  } else {
    fs.renameSync(modsDir, other);
    fs.mkdirSync(modsDir);
  }
  expect(() => owner.deploy(options)).toThrow(/Mods directory changed/);
  owner.release();
  expect(listMods(modsDir)).toEqual([]);
  expect(listMods(other)).toEqual([]);
});

test("claims one physical installation without listing the lease as a mod", () => {
  const root = fs.mkdtempSync(join(tmpdir(), "install-owner-"));
  onTestFinished(() => fs.rmSync(root, { recursive: true, force: true }));
  const mods = join(root, "Mods"),
    alias = join(root, "alias");
  const lease = tryAcquireInstallation(mods);
  if (!lease) throw new Error("Expected the first claim to succeed.");
  fs.symlinkSync(mods, alias, "dir");
  expect(tryAcquireInstallation(alias)).toBeUndefined();
  expect(listMods(alias)).toEqual([]);
  lease.release();
  const replacement = tryAcquireInstallation(alias);
  expect(replacement).toBeDefined();
  lease.release();
  expect(tryAcquireInstallation(mods)).toBeUndefined();
  replacement?.release();
  expect(fs.readdirSync(root).sort()).toEqual(["Mods", "alias"]);
});

test("an existing-only claim neither recreates a missing destination nor adopts its replacement", () => {
  const { root, modsDir, alias, owner } = fixture();
  owner.release();
  const { dev, ino } = fs.statSync(modsDir, { bigint: true });
  const requireExisting = { path: fs.realpathSync.native(modsDir), dev, ino };
  const claim = () => tryAcquireInstallation(alias, { requireExisting });
  const original = claim();
  if (!original) throw new Error("Expected a claim on the selected directory");
  expect(tryAcquireInstallation(modsDir)).toBeUndefined();
  original.release();
  fs.renameSync(modsDir, join(root, "original"));
  expect(() => tryAcquireInstallation(modsDir, { requireExisting })).toThrow();
  expect(fs.existsSync(modsDir)).toBe(false);
  fs.mkdirSync(modsDir);
  expect(claim).toThrow(/changed before acquisition/);
  expect(fs.readdirSync(root).filter((entry) => entry.endsWith(".lock"))).toEqual([]);
});

test("never releases a replacement owner after lock displacement", () => {
  const { root, modsDir: mods, owner, options } = fixture();
  const lock = fs.readdirSync(root).find((entry) => entry.endsWith(".lock"));
  if (!lock) throw new Error("Missing lock");
  fs.renameSync(join(root, lock), join(root, "displaced"));
  const replacement = tryAcquireInstallation(mods);
  expect(() => owner.deploy(options)).toThrow(/ownership changed/);
  expect(() => owner.release()).toThrow();
  expect(tryAcquireInstallation(mods)).toBeUndefined();
  expect(listMods(mods)).toEqual([]);
  replacement?.release();
});

function selectionFixture() {
  const { owner, modsDir, alias } = fixture();
  const { dev, ino } = fs.statSync(modsDir, { bigint: true });
  const binding = { directory: alias, path: fs.realpathSync.native(modsDir), dev, ino };
  const { targetDir } = owner.deployFiles({
    modId: "example",
    files: [
      { relativePath: "example.modinfo", content: "example" },
      { relativePath: "config.xml", content: "config" },
      { relativePath: "script.js", content: "first" },
    ],
  });
  return { binding, owner, targetDir };
}

test.each(["idle", "owned"])("refuses payload drift between %s inventory observations", (mode) => {
  const { binding, owner, targetDir } = selectionFixture();
  const claim = mode === "owned" ? owner : undefined;
  if (!claim) owner.release();
  try {
    let count = 0;
    const result = readInstalledMod(
      binding,
      "example",
      (xml) => {
        if (++count === 2) fs.writeFileSync(join(targetDir, "script.js"), "other");
        return xml;
      },
      claim
    );
    expect(count).toBe(2);
    expect(result).toBeNull();
    const stable = readInstalledMod(binding, "example", (xml) => xml, claim);
    expect(stable?.definitions.get("config.xml")?.toString()).toBe("config");
    expect(stable?.definitions.has("script.js")).toBe(false);
  } finally {
    claim?.release();
  }
});

test("rejects losing a claim while identifying the installed owner", () => {
  const { binding, owner } = selectionFixture();
  const result = readInstalledMod(
    binding,
    "example",
    (xml) => {
      owner.release();
      return xml;
    },
    owner
  );
  expect(result).toBeNull();
});

test.each(["hard", "symbolic"])("rejects a %s link even outside the declared script", (kind) => {
  const { binding, owner, targetDir } = selectionFixture();
  owner.release();
  const file = join(targetDir, "script.js");
  const link = join(targetDir, "extra");
  if (kind === "hard") fs.linkSync(file, link);
  else fs.symlinkSync(file, link);
  expect(readInstalledMod(binding, "example", (xml) => xml)).toBeNull();
});
