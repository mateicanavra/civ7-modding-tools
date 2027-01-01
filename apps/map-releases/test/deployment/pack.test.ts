import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { mapHosts } from "@civ7/map-realization";
import { type MapConfigEnvelope, snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import { sha256Hex, stableStringify } from "@civ7/mapgen-core";
import {
  installStagedMod,
  plannedInventory,
  readVerifiedMod,
  stageMod,
  tryAcquireInstallation,
} from "@civ7/plugin-mods";
import { releaseFiles } from "../../src/build.js";
import { installRelease } from "../../src/install.js";
import { packFiles } from "../../src/plans/pack.js";
import { type Pack, pack, packSelection, releases } from "../../src/products/releases.js";
import { readProjectMembers } from "../../src/sources.js";

const app = resolve(import.meta.dirname, "../..");
const repo = resolve(app, "../..");
const roots: string[] = [];
function temporary() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "map releases ")));
  roots.push(root);
  return root;
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const programs = JSON.parse(
  readFileSync(new URL("program.json", import.meta.resolve("@civ7/map-realization")), "utf8")
);

function checkScript(directory: string, config: MapConfigEnvelope) {
  const source = readFileSync(join(directory, "maps", config.id + ".js"));
  const lf = source.indexOf(10);
  const match = /^const __mapInput = JSON\.parse\((.+)\);$/.exec(source.subarray(0, lf).toString());
  if (!match) throw new Error("Missing input for " + config.id);
  const input = JSON.parse(JSON.parse(match[1]));
  expect(input).toMatchObject({
    kind: "catalog",
    config,
    configHash: sha256Hex(stableStringify(config.config)),
    envelopeHash: sha256Hex(stableStringify(config)),
  });
  expect(input.runCorrelation).toBeUndefined();
  expect(Boolean(input.plotEffectAliases)).toBe(config.recipe === "standard");
  const program = createHash("sha256")
    .update(source.subarray(lf + 1))
    .digest("hex");
  expect(program).toBe(
    config.recipe === "standard" ? programs.programSha256 : programs.heartlandsProgramSha256
  );
}

test("each product has an independent output and only named maps join the bulk deploy", () => {
  const { targets } = JSON.parse(readFileSync(join(app, "project.json"), "utf8"));
  const slugs = Object.keys(releases);
  expect(targets.build.dependsOn).toEqual(slugs.map((slug) => "build-" + slug));
  expect(targets.deploy.dependsOn).toEqual(["build-swooper", "build-heartlands"]);
  for (const slug of slugs) {
    expect(targets["build-" + slug].outputs).toEqual([
      "{projectRoot}/dist/" + slug + "/**",
      "{projectRoot}/dist/" + slug + ".json",
    ]);
    expect(targets["deploy-" + slug]).toMatchObject({ dependsOn: ["build-" + slug], cache: false });
  }
});

test("one optional installation contains all declared maps and leaves named installations independent", async () => {
  const mods = temporary();
  const env = { CIV7_MODS_DIR: mods };
  const { targetDir } = installRelease("pack", env);
  expect(readdirSync(mods)).toEqual(["civ7-map-pack"]);
  const files = plannedInventory(await releaseFiles("pack", repo));
  expect(JSON.parse(readFileSync(join(app, "dist/pack.json"), "utf8"))).toEqual({
    ...releases.pack,
    files,
  });
  readVerifiedMod(targetDir, files, "installed pack");
  const names = pack.members.map(({ configId }) => configId);
  expect(new Set(names).size).toBe(names.length);
  const registration = readFileSync(join(targetDir, "config.xml"), "utf8");
  const manifest = readFileSync(join(targetDir, "civ7-map-pack.modinfo"), "utf8");
  expect([...registration.matchAll(/\bFile="([^"]+)"/g)].map((m) => m[1])).toEqual(
    names.map((id) => "{civ7-map-pack}/maps/" + id + ".js")
  );
  expect([...manifest.matchAll(/<Item>(maps\/[^<]+)<\/Item>/g)].map((m) => m[1])).toEqual(
    names.map((id) => "maps/" + id + ".js")
  );
  for (const raw of await readProjectMembers(repo, pack.members)) {
    const config = snapshotMapConfigEnvelope(raw);
    if (!config) throw Error("Invalid selected config");
    checkScript(targetDir, config);
  }
  const named = (["swooper", "heartlands"] as const).map((slug) => ({
    slug,
    ...installRelease(slug, env),
  }));
  readVerifiedMod(targetDir, files, "pack after named deploy");
  const path = join(targetDir, "maps", names[0] + ".js");
  writeFileSync(path, "stale");
  const claim = tryAcquireInstallation(mods);
  if (!claim) throw Error("Expected an idle installation");
  try {
    expect(() => installRelease("pack", env)).toThrow("Another operation owns");
    expect(readFileSync(path, "utf8")).toBe("stale");
  } finally {
    claim.release();
  }
  installRelease("pack", env);
  readVerifiedMod(targetDir, files, "repaired pack");
  for (const item of named)
    readVerifiedMod(
      item.targetDir,
      plannedInventory(await releaseFiles(item.slug, repo)),
      item.slug
    );
}, 30000);

test("an equal-count script swap or a different selection cannot replace an installation", () => {
  const root = temporary();
  const env = { CIV7_MODS_DIR: join(root, "Mods") };
  const { targetDir } = installRelease("pack", env);
  const input = join(root, "dist/pack");
  cpSync(join(app, "dist/pack"), input, { recursive: true });
  const receipt = readFileSync(join(app, "dist/pack.json"), "utf8");
  const { files } = JSON.parse(receipt);
  writeFileSync(input + ".json", receipt);
  const script = join(input, "maps", pack.members[0].configId + ".js");
  const original = readFileSync(script);
  // Substitute a different, valid map script without changing the file count.
  cpSync(join(app, "dist/swooper/maps/swooper-earthlike.js"), script);
  expect(() => installRelease("pack", env, root)).toThrow("does not match the expected files");
  writeFileSync(script, original);
  writeFileSync(
    input + ".json",
    JSON.stringify({ ...releases.pack, members: pack.members.slice(1), files })
  );
  expect(() => installRelease("pack", env, root)).toThrow(
    "does not match the requested deployment"
  );
  readVerifiedMod(targetDir, files, "intact installation");
});

test("a source-backed pack selects saved variants from both projects without widening either release", async () => {
  const root = temporary();
  const source = (recipe: string, id: string) => {
    const host = mapHosts.find((h) => h.recipeId === recipe)!;
    const directory = join(root, host.project.directory);
    mkdirSync(directory, { recursive: true });
    return join(directory, id + ".config.json");
  };
  const members = [
    { recipe: "standard", configId: "dry-earth-test" },
    { recipe: "orison-heartlands", configId: "higher-sea-test" },
  ];
  // Exercise a mixed selection independently of the operator's current pack.
  const named = mapHosts.flatMap(({ recipeId, project }) =>
    project.memberIds.map((configId) => ({ recipe: recipeId, configId }))
  );
  const choice: Pack = { ...pack, members: [...members, ...named] };
  for (const { recipe, configId } of named) {
    const file = source(recipe, configId);
    cpSync(join(repo, relative(root, file)), file);
  }
  for (const [i, { recipe, configId }] of members.entries()) {
    const host = mapHosts.find((h) => h.recipeId === recipe)!;
    const id = i === 0 ? "swooper-earthlike" : "orison-heartlands";
    const raw = JSON.parse(
      readFileSync(join(repo, host.project.directory, id + ".config.json"), "utf8")
    );
    raw.id = configId;
    raw.name = i === 0 ? "Dry Earth" : "Higher Sea";
    if (i === 0) raw.config["hydrology-climate-baseline"].knobs.dryness = "dry";
    else raw.config.sea = 0.46;
    expect(host.project.memberIds).not.toContain(configId);
    writeFileSync(source(recipe, configId), JSON.stringify(raw, null, 2) + "\n");
    // A scan or an unqualified ID lookup would also encounter this other project's file.
    writeFileSync(source(members[1 - i].recipe, configId), "unselected");
  }
  const inputs = await readProjectMembers(root, choice.members);
  const plan = packFiles(choice, inputs);
  const output = join(root, "dist/pack");
  const selection = packSelection(choice);
  await stageMod(output, plan, selection);
  const path = source("standard", members[0].configId);
  rmSync(path);
  await expect(readProjectMembers(root, choice.members)).rejects.toThrow("ENOENT");
  // Deploy the immutable release even after the project changes.
  const { targetDir } = installStagedMod({
    inputDir: output,
    modsDir: join(root, "Mods"),
    selection,
  });
  expect(readdirSync(join(root, "Mods"))).toEqual(["civ7-map-pack"]);
  expect(readdirSync(join(targetDir, "maps")).sort()).toEqual(
    choice.members.map(({ configId }) => configId + ".js").sort()
  );
  for (const raw of inputs) checkScript(targetDir, snapshotMapConfigEnvelope(raw)!);
  expect(() => packFiles(choice, [...inputs].reverse())).toThrow(
    "Expected standard/dry-earth-test"
  );
  expect(() => packFiles(choice, [{ dryness: "dry" }, ...inputs.slice(1)])).toThrow(
    "Expected standard/dry-earth-test"
  );
  expect(() => packFiles(choice, inputs.slice(1))).toThrow("Incomplete pack membership");
}, 30000);
