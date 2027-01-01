import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildSwooperCatalogModFilePlan,
  buildSwooperStudioMapModFilePlan,
  mapHosts,
} from "@civ7/map-realization";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import {
  buildStudioRunGenerationManifest,
  buildStudioRunGenerationManifestPayload,
  STUDIO_RUN_MOD_ID,
  SWOOPER_PHYSICS_MOD_ID,
} from "@civ7/studio-run-workspace";
import {
  projectSwooperMapConfigCatalog,
  serializeSwooperMapConfig,
} from "@swooper/swooper-physics/authoring";
import {
  loadSwooperStudioDeployConfigRegistry,
  stageCatalog,
  stageStudioMap,
} from "../../src/build.js";
import {
  installLocalSwooperPhysicsMod,
  installStudioMap,
} from "../../src/runtime/adapters/local-mod-install.js";

const roots: string[] = [];
const configs = projectSwooperMapConfigCatalog();
const release = buildSwooperCatalogModFilePlan({ configs });
const earth = configs.find((c) => c.canonicalConfig.id === "swooper-earthlike")!.canonicalConfig;
const hash = (data: Uint8Array | string) => createHash("sha256").update(data).digest("hex");

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function snapshot(root: string) {
  return ["", ...readdirSync(root, { recursive: true, encoding: "utf8" }).sort()].map((path) => {
    const file = join(root, path);
    const stat = lstatSync(file, { bigint: true });
    return [
      path,
      stat.dev,
      stat.ino,
      stat.mtimeNs,
      stat.isFile() ? hash(readFileSync(file)) : null,
    ];
  });
}

async function fixture() {
  const appRoot = realpathSync(mkdtempSync(join(tmpdir(), "studio-map-")));
  roots.push(appRoot);
  const modsDir = join(appRoot, "Mods");
  const studio = join(modsDir, STUDIO_RUN_MOD_ID);
  const stable = join(modsDir, SWOOPER_PHYSICS_MOD_ID);
  const inputDir = join(appRoot, "dist/mod");
  const staged = join(appRoot, "dist/studio-map");
  const deployRelease = () => installLocalSwooperPhysicsMod({ inputDir, modsDir, saved: null });
  const install = () => installStudioMap({ appRoot, modsDir, configs });
  await stageCatalog(appRoot, release, false, null);
  expect(existsSync(staged)).toBe(false);
  await stageStudioMap(appRoot);
  return { appRoot, modsDir, studio, stable, staged, deployRelease, install };
}

function replaceWithDraft(modsDir: string, studio: string) {
  const manifest = buildStudioRunGenerationManifest(
    buildStudioRunGenerationManifestPayload({
      requestId: "studio-map-after-install",
      launchEnvelope: {
        seed: 1234,
        gameSeed: 5678,
        worldSettings: { mapSize: "MAPSIZE_TINY" },
        setupConfig: {
          gameOptions: {},
          mapOptions: {},
          playerOptions: [{ playerId: 0, options: {} }],
        },
        canonicalConfig: earth,
      },
    })
  );
  const host = mapHosts.find(({ recipeId }) => recipeId === earth.recipe)!;
  const draft = host.draft.plan(manifest);
  const changed = draft.files.filter(
    (f) => hash(readFileSync(join(studio, f.relativePath))) !== hash(f.content)
  );
  expect(changed.map((f) => f.relativePath)).toEqual(["maps/studio-run.js"]);
  const owner = tryAcquireInstallation(modsDir)!;
  try {
    owner.deployFiles({ modId: STUDIO_RUN_MOD_ID, files: draft.files });
  } finally {
    owner.release();
  }
  expect(readFileSync(join(studio, "maps/studio-run.js"), "utf8")).toContain(
    manifest.generationManifestDigest
  );
}

test("first install preserves the catalog and later provisioning cannot reset a Run", async () => {
  const { appRoot, modsDir, studio, stable, staged, deployRelease, install } = await fixture();
  deployRelease();
  expect(existsSync(studio)).toBe(false);
  const before = snapshot(stable);
  const starter = buildSwooperStudioMapModFilePlan();
  expect(JSON.parse(readFileSync(staged + ".json", "utf8"))).toEqual({
    mode: "studio-map",
    modId: STUDIO_RUN_MOD_ID,
    files: starter.files.map((f) => ({ path: f.relativePath, sha256: hash(f.content) })),
  });
  expect(install()).toEqual({ targetDir: studio, modsDir, filesCopied: 4 });
  expect(snapshot(stable)).toEqual(before);
  const first = snapshot(studio);
  expect(install).toThrow("already exists");
  expect(snapshot(studio)).toEqual(first);
  replaceWithDraft(modsDir, studio);
  const afterRun = snapshot(studio);
  await stageStudioMap(appRoot);
  expect(install).toThrow("already exists");
  expect(snapshot(stable)).toEqual(before);
  expect(snapshot(studio)).toEqual(afterRun);
  deployRelease();
  expect(snapshot(studio)).toEqual(afterRun);
});

test("a saved map ID qualifies only its exact installed catalog and cannot reset a draft", async () => {
  const { appRoot, modsDir, stable, studio, install } = await fixture();
  const extra = serializeSwooperMapConfig({ ...earth, id: "river-trial", name: "River Trial" });
  const saved = { configId: extra.configId, sourceSha256: hash(extra.content) };
  const source = join(appRoot, "river-trial.config.json");
  writeFileSync(source, extra.content);
  const provision = async () => {
    const configs = await loadSwooperStudioDeployConfigRegistry({
      configDirectory: appRoot,
      installedConfigId: extra.configId,
    });
    return installStudioMap({ appRoot, modsDir, configs });
  };
  const selected = await loadSwooperStudioDeployConfigRegistry({ configDirectory: appRoot, saved });
  const plan = buildSwooperCatalogModFilePlan({ configs: selected });
  const save = () => {
    const owner = tryAcquireInstallation(modsDir)!;
    try {
      owner.deployFiles({ modId: SWOOPER_PHYSICS_MOD_ID, files: plan.files });
    } finally {
      owner.release();
    }
  };
  save();
  const before = snapshot(stable);
  expect(install).toThrow("SWOOPER_STUDIO_DEPLOY_CONFIG_ID");
  expect(existsSync(studio)).toBe(false);
  writeFileSync(
    source,
    JSON.stringify({ ...JSON.parse(extra.content), name: "Changed after Save" })
  );
  await expect(provision()).rejects.toThrow("differs from the selected catalog");
  expect(existsSync(studio)).toBe(false);
  expect(snapshot(stable)).toEqual(before);
  writeFileSync(source, extra.content);
  const script = join(stable, "maps/river-trial.js");
  const bytes = readFileSync(script);
  writeFileSync(script, Buffer.alloc(bytes.length));
  const changed = snapshot(stable);
  await expect(provision()).rejects.toThrow("differs from the selected catalog");
  expect(existsSync(studio)).toBe(false);
  expect(snapshot(stable)).toEqual(changed);
  writeFileSync(script, bytes);
  const restored = snapshot(stable);
  expect((await provision()).filesCopied).toBe(4);
  expect(snapshot(stable)).toEqual(restored);
  replaceWithDraft(modsDir, studio);
  const installed = snapshot(studio);
  await expect(provision()).rejects.toThrow("already exists");
  expect(snapshot(studio)).toEqual(installed);
  expect(snapshot(stable)).toEqual(restored);
  save();
  expect(snapshot(studio)).toEqual(installed);
});

test("refuses absent or changed dependency, ambiguous destination and competing alias", async () => {
  const { appRoot, modsDir, stable, studio, deployRelease, install } = await fixture();
  expect(() => installStudioMap({ appRoot, modsDir: "relative", configs })).toThrow("absolute");
  expect(install).toThrow();
  expect(existsSync(modsDir)).toBe(false);
  mkdirSync(modsDir);
  expect(install).toThrow("Swooper Maps");
  deployRelease();
  const alias = join(appRoot, "alias");
  symlinkSync(modsDir, alias, "dir");
  const held = tryAcquireInstallation(alias)!;
  try {
    expect(install).toThrow("Another operation owns");
  } finally {
    held.release();
  }
  const data = join(stable, "data/biome-hazards.xml");
  const bytes = readFileSync(data);
  writeFileSync(data, Buffer.alloc(bytes.length));
  const changed = snapshot(stable);
  expect(install).toThrow("Swooper Maps");
  expect(snapshot(stable)).toEqual(changed);
  expect(existsSync(studio)).toBe(false);
  writeFileSync(data, bytes);
  const before = snapshot(stable);
  symlinkSync(stable, studio, "dir");
  expect(install).toThrow("already exists");
  expect(lstatSync(studio).isSymbolicLink()).toBe(true);
  expect(snapshot(stable)).toEqual(before);
});

test("rejects wrong or forged inventories and any staging drift before installing", async () => {
  const { appRoot, staged, studio, stable, deployRelease, install } = await fixture();
  deployRelease();
  const before = snapshot(stable);
  const path = staged + ".json";
  const extra = join(staged, "extra.modinfo");
  writeFileSync(extra, "unexpected");
  await expect(stageStudioMap(appRoot)).rejects.toThrow("Unexpected Studio map output");
  expect(install).toThrow("Unexpected Studio map output");
  rmSync(extra);
  const inventory = JSON.parse(readFileSync(path, "utf8"));
  writeFileSync(path, readFileSync(join(appRoot, "dist/mod.json")));
  expect(install).toThrow("inventory");
  writeFileSync(path, JSON.stringify(inventory));
  const script = "maps/studio-run.js";
  writeFileSync(join(staged, script), "stale");
  expect(install).toThrow("Changed Studio map output");
  inventory.files.find((f: { path: string }) => f.path === script).sha256 = hash("stale");
  writeFileSync(path, JSON.stringify(inventory));
  expect(install).toThrow("inventory");
  expect(existsSync(studio)).toBe(false);
  expect(snapshot(stable)).toEqual(before);
});
