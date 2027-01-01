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
import { SaxesParser } from "saxes";
import { mapFiles } from "../src/files.js";
import { installRelease } from "../src/install.js";
import { project, selection as release } from "../src/product.js";

const inputDir = resolve(import.meta.dirname, "../dist/mod");
const modId = "orison-heartlands";
const script = "maps/orison-heartlands.js";
const selection = "{orison-heartlands}/maps/orison-heartlands.js";
const shipped = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, "../../..", project.directory, `${modId}.config.json`),
    "utf8"
  )
);
const paths = ["config.xml", script, "orison-heartlands.modinfo", "text.xml"];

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

test("the released script carries the program compiled from the emitted definition", () => {
  const renderer = new URL(import.meta.resolve("@civ7/map-realization"));
  const receipt = JSON.parse(readFileSync(new URL("program.json", renderer), "utf8"));
  const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
  expect(digest(readFileSync(renderer))).toBe(receipt.rendererSha256);
  expect(digest(readFileSync(new URL(import.meta.resolve("@civ7/orison-heartlands"))))).toBe(
    receipt.heartlandsSha256
  );
  const source = readFileSync(join(inputDir, script));
  const boundary = source.indexOf(10);
  expect(boundary).toBeGreaterThan(0);
  // Minification can rename the headless adapter. Its simulation diagnostics still survive.
  expect(source.includes("[SimulatedMap]")).toBe(false);
  expect(digest(source.subarray(boundary + 1))).toBe(receipt.heartlandsProgramSha256);
});

test("setup and gameplay reference the same installed map and localized name", () => {
  expect(inventory(inputDir).map(({ path }) => path)).toEqual(paths);
  const manifest = new SaxesParser();
  let scope = "";
  let value = "";
  const stack: string[] = [];
  const items: string[][] = [];
  const ids: string[] = [];
  let title = "";
  manifest.on("opentag", ({ name, attributes }) => {
    if (name === "Mod") ids.push(attributes.id);
    if (name === "ActionGroup") scope = attributes.scope;
    stack.push(name);
    value = "";
  });
  manifest.on("text", (text) => {
    value += text;
  });
  manifest.on("closetag", ({ name }) => {
    stack.pop();
    if (name === "Name") title = value;
    if (name === "Item") items.push([scope, stack.at(-1)!, value]);
    if (name === "ActionGroup") scope = "";
  });
  manifest.write(readFileSync(join(inputDir, "orison-heartlands.modinfo"), "utf8")).close();
  expect(ids).toEqual([modId, "base-standard"]);
  expect(title).toBe("Orison: Heartlands");
  expect(items).toEqual([
    ["shell", "UpdateDatabase", "config.xml"],
    ["shell", "UpdateText", "text.xml"],
    ["game", "UpdateText", "text.xml"],
    ["game", "ImportFiles", script],
  ]);

  const rows: Record<string, string>[] = [];
  const config = new SaxesParser();
  config.on("opentag", ({ name, attributes }) => {
    if (name === "Row") rows.push(attributes);
  });
  config.write(readFileSync(join(inputDir, "config.xml"), "utf8")).close();
  expect(rows).toEqual([
    {
      File: selection,
      Name: "LOC_MAP_ORISON_HEARTLANDS_NAME",
      Description: "LOC_MAP_ORISON_HEARTLANDS_DESCRIPTION",
      SortIndex: "513",
    },
    {
      ParameterID: "MapSeaLevel",
      ConfigurationGroup: "Map",
      ConfigurationKey: "MapScript",
      Operator: "NotEquals",
      ConfigurationValue: selection,
    },
  ]);

  const text = new SaxesParser();
  const messages = new Map<string, string>();
  let tag = "";
  text.on("opentag", ({ name, attributes }) => {
    if (name === "Row") tag = attributes.Tag;
    value = "";
  });
  text.on("text", (part) => {
    value += part;
  });
  text.on("closetag", ({ name }) => {
    if (name === "Text") messages.set(tag, value);
  });
  text.write(readFileSync(join(inputDir, "text.xml"), "utf8")).close();
  expect(messages.get(rows[0].Name)).toBe(title);
  expect(messages.get(rows[0].Description)).toBe(shipped.description);
});

test("a malformed script identity cannot escape its registration", () => {
  expect(() => mapFiles([])).toThrow("Incomplete release membership");
  expect(() => mapFiles([{ ...shipped, id: "../other" }])).toThrow("Invalid map registration");
});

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
    expect(() => installRelease({ CIV7_MODS_DIR: "relative" })).toThrow("CIV7_MODS_DIR");
    const { targetDir } = installRelease(env);
    expect(targetDir).toBe(join(modsDir, modId));
    expect(inventory(targetDir)).toEqual(expectedFiles);
    writeFileSync(join(targetDir, script), "// stale");
    expect(inventory(targetDir)).not.toEqual(expectedFiles);
    const owner = tryAcquireInstallation(modsDir);
    if (!owner) throw Error("Missing installation claim");
    try {
      expect(() => installRelease(env)).toThrow("Another operation owns");
      expect(readFileSync(join(targetDir, script), "utf8")).toBe("// stale");
    } finally {
      owner.release();
    }
    installRelease(env);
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
    expect(() => installRelease({ ...env, CIV7_MODS_DIR: "" })).toThrow("CIV7_MODS_DIR");
    expect(readdirSync(profile)).toEqual([]);
    const { targetDir } = installRelease(env);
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
