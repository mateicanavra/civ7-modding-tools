import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { getCiv7StandardMapSizePreset } from "@civ7/map-policy";
import { CIV7_GAME_RANDOM_SEED_PARAMETER_DESCRIPTOR } from "@civ7/map-policy/setup";
import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import { decodeBoundedJsonLogSeries } from "@civ7/mapgen-core/lib/log";
import type { RunCorrelation } from "@civ7/studio-run-workspace";
import {
  admitStandardMapConfig,
  canonicalMapConfigContentDigest,
  canonicalMapConfigDigest,
  type StandardMapConfigEnvelope,
} from "@swooper/swooper-physics/standard/map-config";

// Only native imports are synthetic. Nothing here supplies a recipe, adapter or map definition.
const nativeModules = new Map<string, string[]>([
  [
    "/base-standard/maps/map-globals.js",
    ["g_PolarWaterRows", "g_DesiredBufferBetweenMajorStarts", "g_RequiredBufferBetweenMajorStarts"],
  ],
  ["/base-standard/maps/assign-advanced-start-region.js", ["assignAdvancedStartRegions"]],
  [
    "/base-standard/maps/assign-starting-plots.js",
    ["assignStartPositions", "chooseStartSectors", "assignStartPositionsFromHexMap"],
  ],
  ["/base-standard/maps/discovery-generator.js", ["generateDiscoveries"]],
  ["/base-standard/maps/elevation-terrain-generator.js", ["expandCoasts", "generateLakes"]],
  ["/base-standard/maps/feature-biome-generator.js", ["addFeatures", "designateBiomes"]],
  ["/base-standard/maps/map-utilities.js", ["needHumanNearEquator"]],
  ["/base-standard/maps/resource-generator.js", ["generateResources"]],
  ["/base-standard/maps/resource-placement-common.js", []],
  ["/base-standard/scripts/player-areas.js", ["CreateMajorPlayerAreas", "CreatePlayerRegions"]],
  ["/base-standard/maps/snow-generator.js", ["generateSnow"]],
  ["/base-standard/scripts/voronoi-utils.js", ["VoronoiUtils"]],
  ["/base-standard/scripts/hex-map.js", ["HexMap", "HexTileDesc"]],
  [
    "/base-standard/scripts/voronoi-types.js",
    ["BiomeType", "FeatureType", "TerrainType", "WrapType"],
  ],
]);

const tiny = getCiv7StandardMapSizePreset("MAPSIZE_TINY");
const marker = "[mapgen-evidence]";

type Seeds = { seed: number; gameSeed: number };
type Run = Seeds & { correlation: RunCorrelation };

export const controllerHazards = {
  PLOTEFFECT_DESERT_HEAT: "PLOTEFFECT_CIV7_CONTROLLER_DESERT_HEAT",
  PLOTEFFECT_FROSTBITE: "PLOTEFFECT_CIV7_CONTROLLER_FROSTBITE",
  PLOTEFFECT_JUNGLE_FEVER: "PLOTEFFECT_CIV7_CONTROLLER_JUNGLE_FEVER",
};

export function checkProgram(
  code: string,
  config: MapConfigEnvelope,
  programSha256: string,
  source?: Run | "starter"
) {
  const run = source === "starter" ? undefined : source;
  const header = run
    ? "// Civ7 run manifest: " + run.correlation.generationManifestDigest + "\n"
    : "";
  assert(code.startsWith(header));
  const start = code.indexOf("\n", header.length) + 1;
  const declaration = code.slice(header.length, start);
  const prefix = "const __mapInput = JSON.parse(";
  assert(declaration.startsWith(prefix) && declaration.endsWith(");\n"));
  const data = JSON.parse(declaration.slice(prefix.length, -3));
  assert.equal(typeof data, "string");
  // Controller scripts use separate physical IDs but the same map program.
  const controllerStandard = source !== undefined && config.recipe === "standard";
  function catalogInput() {
    const standard = admitStandardMapConfig(config);
    return {
      kind: "catalog",
      config,
      configHash: canonicalMapConfigContentDigest(standard),
      envelopeHash: canonicalMapConfigDigest(standard),
    };
  }
  const input = run
    ? { kind: "run", config, seed: run.seed, runCorrelation: run.correlation }
    : catalogInput();
  assert.deepEqual(
    JSON.parse(data),
    controllerStandard ? { ...input, plotEffectAliases: controllerHazards } : input
  );
  const measured = createHash("sha256").update(code.slice(start)).digest("hex");
  assert.equal(measured, programSha256);
  return measured;
}

export async function exerciseInstalledScript(
  code: string,
  config: StandardMapConfigEnvelope,
  launch: Seeds | Run
) {
  const run = "correlation" in launch ? launch : undefined;
  const hooks = new Map<string, (params?: unknown) => void>();
  const calls: unknown[] = [];
  const lines: string[] = [];
  const compiled = new Error("Stop after Standard plan inspection, before native terrain work");
  let nativeSeed = launch.seed;
  let gameSeed = launch.gameSeed;
  let seedReads = 0;
  const context = createContext({
    engine: {
      on(event: string, callback: (params?: unknown) => void) {
        assert(!hooks.has(event));
        hooks.set(event, callback);
      },
      call(method: string, ...args: unknown[]) {
        calls.push([method, ...args]);
      },
    },
    GameplayMap: {
      getGridWidth: () => tiny.dimensions.width,
      getGridHeight: () => tiny.dimensions.height,
      getMapSize: () => tiny.id,
      getRandomSeed() {
        seedReads++;
        assert(!run, "Run must use the requested seed");
        return nativeSeed;
      },
    },
    GameInfo: { Maps: { lookup: (id: string) => (id === tiny.id ? tiny.mapInfo : undefined) } },
    Players: { getAliveMajorIds: () => [0] },
    Configuration: {
      getGameValue: (key: string) =>
        key === CIV7_GAME_RANDOM_SEED_PARAMETER_DESCRIPTOR.authoredValueRead.key
          ? gameSeed
          : undefined,
    },
    console: {
      log(line: string) {
        if (!line.includes(marker)) return;
        lines.push(line);
        if (decodeBoundedJsonLogSeries(lines, marker).length) throw compiled;
      },
      error() {
        // The entrypoint logs and rethrows the sentinel, as well as genuine failures.
      },
    },
  });
  const script = new SourceTextModule(code, { context });
  const linked = new Set<string>();
  await script.link((specifier) => {
    const names = nativeModules.get(specifier);
    assert(names, "Unexpected map import " + specifier);
    linked.add(specifier);
    return new SyntheticModule(
      names,
      function () {
        for (const name of names)
          this.setExport(name, () => assert.fail("Unexpected call to " + name));
      },
      { context }
    );
  });
  await script.evaluate();
  assert(linked.has("/base-standard/maps/map-globals.js"));
  assert.deepEqual([...hooks.keys()].sort(), ["GenerateMap", "RequestMapInitData"]);
  // Compare data across realms without relying on common object prototypes.
  const exported = (
    script.namespace as { default: Record<string, unknown> & { recipe: { id: string } } }
  ).default;
  const definition = JSON.parse(JSON.stringify({ ...exported, recipe: exported.recipe.id }));
  assert.equal(definition.recipe, config.recipe);
  assert.deepEqual(definition.envelope, config);
  assert.deepEqual(definition.settings, config.config);
  assert.equal(definition.sourceConfigId, config.id);
  assert.equal(definition.seed, run?.seed);
  assert.deepEqual(definition.runCorrelation, run?.correlation);
  assert.equal(definition.configHash, run ? undefined : canonicalMapConfigContentDigest(config));
  const envelopeHash = run ? undefined : canonicalMapConfigDigest(config);
  assert.equal(definition.envelopeHash, envelopeHash);

  const init = { mapSize: tiny.id, ...tiny.dimensions, ...config.latitudeBounds };
  const initialize = hooks.get("RequestMapInitData");
  const generate = hooks.get("GenerateMap");
  assert(initialize && generate);
  initialize(init);
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ["SetMapInitData", { ...init, wrapX: true, wrapY: false }],
  ]);
  const inspectGeneration = () => {
    lines.length = 0;
    seedReads = 0;
    assert.throws(
      () => generate(),
      (error: unknown) => error === compiled
    );
    assert.equal(seedReads, run ? 0 : 1);

    const series = decodeBoundedJsonLogSeries(lines, marker);
    assert.equal(series.length, 1);
    const payload = series[0].payload as Record<string, unknown>;
    const seed = run?.seed ?? nativeSeed;
    assert.equal(payload.seed, seed);
    assert.equal(payload.mapId, config.id);
    assert.equal(payload.sourceConfigId, config.id);
    assert.equal(payload.mapSize, tiny.id);
    assert.deepEqual(payload.dimensions, tiny.dimensions);
    const identity = run?.correlation ?? {
      requestId: null,
      runArtifactId: null,
      canonicalConfigDigest: null,
      generationManifestDigest: null,
      envelopeHash,
    };
    for (const [key, value] of Object.entries(identity)) assert.equal(payload[key], value, key);
    assert.equal("launchEnvelopeDigest" in payload, !!run);
    assert.equal("envelopeHash" in payload, !run);
    const plan = payload.recipePlan as {
      recipeId: string;
      planFingerprint: string;
      initialSetup: { value: { map: { mapSeed: number }; gameSeed: number } };
    };
    assert.equal(plan.recipeId, config.recipe);
    assert.equal(plan.initialSetup.value.map.mapSeed, seed);
    assert.equal(plan.initialSetup.value.gameSeed, gameSeed);
    assert.match(plan.planFingerprint, /^[0-9a-f]{64}$/);
    return plan.planFingerprint;
  };

  // Keep the registered script and its identity. Vary one native input at a time.
  const first = inspectGeneration();
  nativeSeed = 98765;
  const afterNativeMapSeedChange = inspectGeneration();
  if (run) assert.equal(afterNativeMapSeedChange, first);
  else assert.notEqual(afterNativeMapSeedChange, first);
  gameSeed = -54321;
  assert.notEqual(inspectGeneration(), afterNativeMapSeedChange);
  return first;
}
