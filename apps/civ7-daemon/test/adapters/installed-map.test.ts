import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import { expect, it, onTestFinished } from "vitest";
import { readInstalledMap } from "../../src/runtime/adapters/maps/installed-map.js";
import { selectInstallation } from "../../src/runtime/adapters/target-ownership.js";

const modId = "local-example";
const script = "maps/actual.js";
const mapScript = `{${modId}}/${script}`;
const row = `<Row File="${mapScript}"/>`;
const config = `<Database><Maps>${row}</Maps></Database>`;
const manifest = `<Mod id="${modId}" version="1" xmlns="ModInfo">
  <Dependencies><Mod id="base-standard"/></Dependencies>
  <ActionGroups>
    <ActionGroup scope="shell"><Actions>
      <UpdateDatabase><Item>setup/choices.xml</Item></UpdateDatabase>
    </Actions></ActionGroup>
    <ActionGroup scope="game"><Actions>
      <ImportFiles><Item>${script}</Item></ImportFiles>
    </Actions></ActionGroup>
  </ActionGroups>
</Mod>`;
const payload = {
  "definition.modinfo": manifest,
  "setup/choices.xml": config,
  [script]: "export const local = 1;",
  "extra.txt": "first",
};

function fixture() {
  const root = fs.mkdtempSync(join(tmpdir(), "installed-map-"));
  onTestFinished(() => fs.rmSync(root, { recursive: true, force: true }));
  const directory = join(root, "Mods");
  fs.mkdirSync(directory);
  const mods = selectInstallation(directory);
  if (!mods) throw new Error("Missing installation.");
  const claim = tryAcquireInstallation(directory, { requireExisting: mods });
  if (!claim) throw new Error("Missing claim.");
  const { targetDir } = claim.deployFiles({
    modId: "renamed-folder",
    files: Object.entries(payload).map(([relativePath, content]) => ({ relativePath, content })),
  });
  claim.release();
  return { root, mods, targetDir };
}

it("selects by exact manifest ID, then observes the same inventory under its own claim", async () => {
  const { mods, targetDir } = fixture();
  expect(await readInstalledMap(mods, { modId: "renamed-folder" })).toBeNull();
  expect(await readInstalledMap(mods, { modId: modId.toUpperCase() })).toBeNull();
  expect(await readInstalledMap(mods, { modId: "../local-example" })).toBeNull();
  const initial = await readInstalledMap(mods, { modId });
  const files = Object.keys(payload)
    .sort()
    .map((path) => ({
      path,
      sha256: createHash("sha256")
        .update(fs.readFileSync(join(targetDir, path)))
        .digest("hex"),
    }));
  expect(initial).toEqual({
    modId,
    mapScript,
    inventoryDigest: createHash("sha256").update(JSON.stringify(files)).digest("hex"),
  });
  const owner = tryAcquireInstallation(mods.directory, { requireExisting: mods });
  if (!owner) throw new Error("Missing claim.");
  try {
    expect(await readInstalledMap(mods, { modId })).toBeNull();
    expect(await readInstalledMap(mods, { modId }, owner)).toEqual(initial);
    const other = fixture();
    expect(await readInstalledMap(other.mods, { modId }, owner)).toBeNull();
    expect(await readInstalledMap(mods, { modId }, { ...owner })).toBeNull();
    for (const path of ["extra.txt", script, "another.txt"]) {
      fs.writeFileSync(join(targetDir, path), "other");
      const changed = await readInstalledMap(mods, { modId }, owner);
      expect(changed).toMatchObject({ modId, mapScript });
      expect(changed?.inventoryDigest).not.toBe(initial?.inventoryDigest);
    }
  } finally {
    owner.release();
  }
  expect(await readInstalledMap(mods, { modId }, owner)).toBeNull();
});

it("refuses two owners even under unrelated folder and manifest names", async () => {
  const { mods, targetDir } = fixture();
  const other = join(mods.directory, "unrelated");
  fs.cpSync(targetDir, other, { recursive: true });
  fs.renameSync(join(other, "definition.modinfo"), join(other, "different.modinfo"));
  expect(await readInstalledMap(mods, { modId })).toBeNull();
  fs.writeFileSync(join(other, "different.modinfo"), manifest.replace(modId, "neighbor"));
  expect(await readInstalledMap(mods, { modId })).toMatchObject({ modId, mapScript });
});

it.each([
  ["duplicate map", "setup/choices.xml", config.replace(row, row + row)],
  ["foreign script", "setup/choices.xml", config.replace(modId, "other")],
  ["unsafe path", "setup/choices.xml", config.replace(script, "../outside.js")],
  [
    "unreferenced registration",
    "definition.modinfo",
    manifest.replace("choices.xml", "unused.xml"),
  ],
  ["wrong scope", "definition.modinfo", manifest.replace('scope="game"', 'scope="shell"')],
  ["missing import", "definition.modinfo", manifest.replace(script, "maps/other.js")],
  ["comment only", "setup/choices.xml", config.replace(row, `<!--${row}-->`)],
  ["malformed XML", "setup/choices.xml", config.slice(0, -1)],
  ["doctype", "definition.modinfo", "<!DOCTYPE Mod>" + manifest],
  ["empty script", script, ""],
])("refuses %s", async (_, path, xml) => {
  const { mods, targetDir } = fixture();
  fs.writeFileSync(join(targetDir, path), xml);
  expect(await readInstalledMap(mods, { modId })).toBeNull();
});

it("rejects a replaced Mods root, even at the same path with the same installed files", async () => {
  const { root, mods } = fixture();
  const previous = join(root, "previous");
  fs.renameSync(mods.directory, previous);
  fs.cpSync(previous, mods.directory, { recursive: true });
  expect(await readInstalledMap(mods, { modId })).toBeNull();
  const fresh = selectInstallation(mods.directory);
  if (!fresh) throw new Error("Missing replacement");
  expect(await readInstalledMap(fresh, { modId })).toMatchObject({ modId, mapScript });
});

it("resolves an exact non-first catalog row across shell actions and binds sibling bytes", async () => {
  const { mods, targetDir } = fixture();
  const other = "maps/actual-two.js";
  const selected = "{local-example}/" + other;
  const select = () => readInstalledMap(mods, { modId, mapId: "actual-two" });
  const info = join(targetDir, "definition.modinfo");
  const extra = join(targetDir, "setup/more.xml");
  const imports = manifest
    .replace("</UpdateDatabase>", "<Item>setup/more.xml</Item></UpdateDatabase>")
    .replace("</ImportFiles>", "<Item>" + other + "</Item></ImportFiles>");
  const rows = config.replace(mapScript, selected);
  fs.writeFileSync(info, imports);
  fs.writeFileSync(extra, rows);
  fs.writeFileSync(join(targetDir, other), "two");
  const second = await select();
  expect(second).toMatchObject({ mapScript: selected });
  expect(await readInstalledMap(mods, { modId })).toBeNull();
  expect(await readInstalledMap(mods, { modId, mapId: "actual" })).toMatchObject({
    mapScript,
    inventoryDigest: second?.inventoryDigest,
  });
  for (const mapId of [
    "two",
    "Actual-two",
    "actual-two.js",
    "../actual-two",
    "maps/actual-two.js",
    selected,
    "missing",
  ]) {
    expect(await readInstalledMap(mods, { modId, mapId })).toBeNull();
  }
  fs.writeFileSync(join(targetDir, script), "new sibling");
  expect((await select())?.inventoryDigest).not.toBe(second?.inventoryDigest);
  fs.writeFileSync(extra, rows.replace("</Maps>", '<Row File="' + selected + '"/></Maps>'));
  expect(await select()).toBeNull();
  fs.writeFileSync(extra, rows);
  fs.writeFileSync(
    info,
    imports.replace("</ImportFiles>", "<Item>" + other + "</Item></ImportFiles>")
  );
  expect(await select()).toBeNull();
  fs.writeFileSync(info, imports.replace(other, "elsewhere/actual-two.js"));
  expect(await select()).toBeNull();
  fs.writeFileSync(info, imports);
  fs.writeFileSync(join(targetDir, other), "");
  expect(await select()).toBeNull();
});
