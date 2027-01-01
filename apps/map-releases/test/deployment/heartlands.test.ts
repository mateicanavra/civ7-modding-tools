import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import definition from "@civ7/orison-heartlands";
import {
  installStagedMod,
  plannedInventory,
  resolveModsDir,
  stageMod,
  tryAcquireInstallation,
} from "@civ7/plugin-mods";
import { installRelease } from "../../src/install.js";
import { mapFiles } from "../../src/plans/heartlands.js";
import { project, selection as release } from "../../src/products/heartlands.js";

const inputDir = resolve(import.meta.dirname, "../../dist/heartlands");
const modId = "orison-heartlands";
const script = "maps/orison-heartlands.js";
const shipped = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, "../../../..", project.directory, `${modId}.config.json`),
    "utf8"
  )
);

function inventory(root: string) {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => {
      const file = join(entry.parentPath, entry.name);
      const path = relative(root, file).replaceAll(sep, "/");
      return { path, sha256: createHash("sha256").update(readFileSync(file)).digest("hex") };
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

test("replacement repairs a stale four-file install and leaves adjacent mods intact", () => {
  const modsDir = mkdtempSync(join(tmpdir(), "heartlands mods "));
  try {
    const sibling = join(modsDir, "another-mod");
    mkdirSync(sibling);
    writeFileSync(join(sibling, "keep.txt"), "preserve");
    const expectedFiles = inventory(inputDir);
    expect(JSON.parse(readFileSync(inputDir + ".json", "utf8"))).toEqual({
      ...release,
      files: plannedInventory(mapFiles([shipped])),
    });
    const env = { CIV7_MODS_DIR: modsDir };
    expect(() => installRelease("heartlands", { CIV7_MODS_DIR: "relative" })).toThrow(
      "CIV7_MODS_DIR"
    );
    const { targetDir } = installRelease("heartlands", env);
    expect(targetDir).toBe(join(modsDir, modId));
    expect(inventory(targetDir)).toEqual(expectedFiles);
    writeFileSync(join(targetDir, script), "// stale");
    expect(inventory(targetDir)).not.toEqual(expectedFiles);
    const owner = tryAcquireInstallation(modsDir);
    if (!owner) throw Error("Missing installation claim");
    try {
      expect(() => installRelease("heartlands", env)).toThrow("Another operation owns");
      expect(readFileSync(join(targetDir, script), "utf8")).toBe("// stale");
    } finally {
      owner.release();
    }
    installRelease("heartlands", env);
    expect(inventory(targetDir)).toEqual(expectedFiles);
    expect(readFileSync(join(sibling, "keep.txt"), "utf8")).toBe("preserve");
  } finally {
    rmSync(modsDir, { recursive: true, force: true });
  }
});

test("only an omitted release override selects the local profile", () => {
  const profile = mkdtempSync(join(tmpdir(), "heartlands profile "));
  try {
    const env = { HOME: profile, USERPROFILE: profile };
    const { modsDir } = resolveModsDir({
      platform: process.platform,
      home: profile,
      userProfile: profile,
    });
    expect(() => installRelease("heartlands", { ...env, CIV7_MODS_DIR: "" })).toThrow(
      "CIV7_MODS_DIR"
    );
    expect(readdirSync(profile)).toEqual([]);
    const { targetDir } = installRelease("heartlands", env);
    expect(targetDir).toBe(join(modsDir, modId));
    expect(inventory(targetDir)).toEqual(inventory(inputDir));
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
});

test("a new revision replaces only the selected script in a complete two-map package", async () => {
  const root = mkdtempSync(join(tmpdir(), "heartlands package "));
  try {
    const inputDir = join(root, "built");
    const modsDir = join(root, "Mods");
    const selection = { modId, mode: "saved" };
    const sibling = definition.preset({ id: "another-map", name: "Another map" });
    const edited = definition.preset({ id: sibling.id, name: sibling.name }, { sea: 0.7 });
    const install = () => installStagedMod({ inputDir, modsDir, selection });
    await stageMod(inputDir, project.plan([shipped, sibling]), selection);
    const { targetDir } = install();
    const before = inventory(targetDir);
    const next = project.plan([shipped, edited]);
    await stageMod(inputDir, next, selection);
    writeFileSync(join(inputDir, script), "stale sibling");
    expect(install).toThrow("does not match the expected files");
    expect(inventory(targetDir)).toEqual(before);
    await stageMod(inputDir, next, selection);
    install();
    const after = inventory(targetDir);
    expect(after.map((entry) => entry.path)).toEqual(before.map((entry) => entry.path));
    expect(
      after.filter((entry, i) => entry.sha256 !== before[i].sha256).map((entry) => entry.path)
    ).toEqual(["maps/another-map.js"]);
    const config = readFileSync(join(targetDir, "config.xml"), "utf8");
    expect(config).toContain(`{${modId}}/${script}`);
    expect(config).toContain(`{${modId}}/maps/another-map.js`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
