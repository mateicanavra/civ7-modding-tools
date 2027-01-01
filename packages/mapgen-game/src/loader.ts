import type { EngineAdapter, FeatureData } from "@civ7/adapter";
import { assessCiv7SignedIntSeed } from "@civ7/map-policy/setup";
import { encodeBoundedJsonLogLines } from "@civ7/mapgen-core/lib/log";
import { g_PolarWaterRows } from "/base-standard/maps/map-globals.js";
import { HexMap, HexTileDesc } from "/base-standard/scripts/hex-map.js";
import { BiomeType, FeatureType, TerrainType } from "/base-standard/scripts/voronoi-types.js";
import { Civ7Adapter, createCiv7Adapter } from "./adapter.js";
import { captureCiv7MapGenerationSetup, requireRuntimeSignedIntSeed } from "./capture.js";
import { registerMapHooks } from "./hooks.js";
import { depositPolicy, settle, wonderPolicy } from "./official.js";
import type { Proposal } from "./plan.js";
import { assertMapProduct, compileNative, type MapProduct } from "./product.js";
import { riverPlan } from "./rivers.js";
import type { MapRunCorrelation } from "./setup.js";

declare const GameplayMap: {
  getRandomSeed(): number;
  getGridWidth(): number;
  getGridHeight(): number;
};
declare const TerrainBuilder: {
  canHaveFeatureParam(x: number, y: number, feature: FeatureData): boolean;
};

// Match the three-argument form in the official natural-wonder generator.
// Check the modeled footprint. Do not retry with another signature after a write.
class MapAdapter extends Civ7Adapter {
  override canHaveFeatureParam(x: number, y: number, feature: FeatureData) {
    return TerrainBuilder.canHaveFeatureParam(x, y, feature);
  }
}

function vegetate(a: EngineAdapter, cover: NonNullable<Proposal["cover"]>) {
  const ids = new Map<string, number>();
  let mismatches = 0;
  for (const { plot, name, water, nearRiver } of cover) {
    const x = plot % a.width,
      y = Math.floor(plot / a.width);
    if (!ids.has(name)) ids.set(name, a.getFeatureTypeIndex(name));
    const id = ids.get(name)!;
    if (
      a.getFeatureType(x, y) !== a.NO_FEATURE ||
      a.isNavigableRiver(x, y) ||
      id < 0 ||
      !a.canHaveFeature(x, y, id)
    )
      continue;
    if (
      (water && a.isLake(x, y) !== (water === "lake")) ||
      (nearRiver && !a.isAdjacentToRivers(x, y, 2))
    )
      continue;
    a.setFeatureType(x, y, { Feature: id, Direction: -1, Elevation: 0 });
    if (a.getFeatureType(x, y) !== id) mismatches++;
  }
  return mismatches;
}

function validTileName<T extends object>(values: T, name: keyof T) {
  // HexMap reads NavRiver but writeToTerrainBuilder silently projects it as Flat.
  return (
    name !== "Unknown" &&
    name !== "_Length" &&
    name !== "NavRiver" &&
    Number.isInteger(values[name])
  );
}

function realize(a: Civ7Adapter, proposal: Proposal, count: number) {
  const { width, height } = a;
  const world = new HexMap();
  const cells = Array.from({ length: width * height }, (_, i) => {
    const c = proposal.cell(i);
    if (
      !Number.isInteger(c.region) ||
      !Number.isFinite(c.elevation) ||
      !Number.isFinite(c.rain) ||
      !validTileName(TerrainType, c.terrain) ||
      !validTileName(BiomeType, c.biome) ||
      !validTileName(FeatureType, c.feature ?? "None")
    )
      throw Error("Invalid tile projection at " + i);
    return c;
  });
  if (
    proposal.cover?.some((c) => !Number.isInteger(c.plot) || c.plot < 0 || c.plot >= cells.length)
  )
    throw Error("Cover proposal outside map");
  world.initFromTiles(width, height, (x, y) => {
    const c = cells[y * width + x];
    const tile = new HexTileDesc();
    tile.playerLandmassId = c.region;
    tile.terrainType = TerrainType[c.terrain];
    tile.biomeType = BiomeType[c.biome];
    tile.featureType = FeatureType[c.feature ?? "None"];
    return tile;
  });
  world.writeToTerrainBuilder();
  a.validateAndFixTerrain();
  a.recalculateAreas();
  a.stampContinents();
  a.recalculateAreas();
  a.setElevation(cells.map((t) => t.elevation));
  a.generateCliffsFromElevation();
  cells.forEach((t, i) => {
    if (t.terrain !== "Ocean" && t.terrain !== "Coast")
      a.setRainfall(i % width, Math.floor(i / width), t.rain);
  });
  if (proposal.rivers) {
    const caps = a.getRiverCapabilities();
    for (const k of ["setRiverInfo", "finalizeRivers", "riverTypeReadback"] as const)
      if (caps[k].status !== "available") throw Error("Missing " + k);
    const writes = riverPlan(a, proposal.rivers);
    for (const w of writes) a.setRiverInfo(w);
    a.finalizeRivers([false, 25, 2, 2]);
    a.recalculateAreas();
    a.storeWaterData();
    a.validateAndFixTerrain();
    const observed = a.readCurrentRiverSurface();
    const rows = Array(9).fill(0);
    const expected = new Uint8Array(width * height);
    for (const w of writes) expected[w.y * width + w.x] = w.riverClass === "MINOR" ? 1 : 2;
    for (let i = 0; i < expected.length; i++)
      rows[
        expected[i] * 3 + (observed.navigableRiverMask[i] ? 2 : observed.minorRiverMask[i] ? 1 : 0)
      ]++;
    console.log("River intent/readback", JSON.stringify(rows));
  } else a.modelRivers(5, 15, a.getTerrainTypeIndex("TERRAIN_NAVIGABLE_RIVER"));
  if (proposal.wonders) wonderPolicy(a, count, proposal.wonders);
  a.addFloodplains(4, 10);
  const coverReadbackMismatches = proposal.cover ? vegetate(a, proposal.cover) : 0;
  if (!proposal.cover) a.addFeatures(width, height);
  a.validateAndFixTerrain();
  a.recalculateAreas();
  a.storeWaterData();
  a.generateSnow(width, height);
  if (proposal.deposits) depositPolicy(a, proposal.deposits);
  else a.generateOfficialResources(width, height);
  const starts = settle(a, world, proposal);
  a.generateOfficialDiscoveries(starts, g_PolarWaterRows);
  a.recalculateFertility();
  a.assignAdvancedStartRegions();

  // Navigable rivers occupy projected land. This is a generation-time observation.
  let landWaterDifferences = 0;
  cells.forEach((cell, i) => {
    const x = i % width,
      y = Math.floor(i / width);
    const projectedLand = cell.terrain !== "Ocean" && cell.terrain !== "Coast";
    const observedLand = !a.isWater(x, y) || a.isNavigableRiver(x, y);
    if (projectedLand !== observedLand) landWaterDifferences++;
  });
  return { width, height, starts: starts.length, landWaterDifferences, coverReadbackMismatches };
}

export type MapLaunch = Readonly<{
  logPrefix?: string;
  sourceConfigId?: string;
  plotEffectAliases?: Readonly<Record<string, string>>;
}> &
  (
    | { configHash?: string; envelopeHash?: string; runCorrelation?: never; seed?: never }
    | { configHash?: never; envelopeHash?: never; runCorrelation: MapRunCorrelation; seed: number }
  );

type MapEvidencePayloadIdentity = Readonly<{
  requestId: string | null;
  runArtifactId: string | null;
  canonicalConfigDigest: string | null;
  generationManifestDigest: string | null;
}> &
  (
    | Readonly<{ launchEnvelopeDigest: string; envelopeHash?: never }>
    | Readonly<{ envelopeHash: string | null; launchEnvelopeDigest?: never }>
  );

function mapEvidencePayloadIdentityFor(def: MapLaunch): MapEvidencePayloadIdentity {
  if (def.runCorrelation) {
    return {
      requestId: def.runCorrelation.requestId,
      runArtifactId: def.runCorrelation.runArtifactId,
      canonicalConfigDigest: def.runCorrelation.canonicalConfigDigest,
      launchEnvelopeDigest: def.runCorrelation.launchEnvelopeDigest,
      generationManifestDigest: def.runCorrelation.generationManifestDigest,
    };
  }
  return {
    requestId: null,
    runArtifactId: null,
    canonicalConfigDigest: null,
    envelopeHash: def.envelopeHash ?? null,
    generationManifestDigest: null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function isMapRunCorrelation(value: unknown): value is MapRunCorrelation {
  if (!isRecord(value)) return false;
  return (
    typeof value.requestId === "string" &&
    typeof value.runArtifactId === "string" &&
    typeof value.canonicalConfigDigest === "string" &&
    typeof value.launchEnvelopeDigest === "string" &&
    typeof value.generationManifestDigest === "string"
  );
}

function assertCompleteRunCorrelation(def: MapLaunch) {
  const hasDirectRunIdentity =
    "requestId" in def ||
    "runArtifactId" in def ||
    "canonicalConfigDigest" in def ||
    "launchEnvelopeDigest" in def ||
    "generationManifestDigest" in def;
  if (
    hasDirectRunIdentity ||
    ("runCorrelation" in def &&
      (!isMapRunCorrelation(def.runCorrelation) ||
        "envelopeHash" in def ||
        "configHash" in def ||
        !assessCiv7SignedIntSeed(def.seed).ok)) ||
    ("seed" in def && !("runCorrelation" in def))
  ) {
    throw new Error("Run maps require a complete runCorrelation.");
  }
}

function emitBoundedJsonLog(prefix: string, marker: string, payload: unknown): void {
  for (const line of encodeBoundedJsonLogLines({ prefix, marker, payload })) console.log(line);
}

/** One hook pair compiles and executes the selected Core plan on every native roll. */
export function register(product: MapProduct, launch: MapLaunch = {}) {
  assertMapProduct(product);
  assertCompleteRunCorrelation(launch);
  const requestedSeed = launch.seed;
  const prefix = launch.logPrefix ?? "[MapGen]";
  registerMapHooks(
    (params) => {
      const adapter = createCiv7Adapter();
      const mapSizeId = params.mapSize ?? adapter.getMapSizeId();
      const mapInfo = adapter.lookupMapInfo(mapSizeId);
      if (!mapInfo) throw Error("No valid map information");
      const width = params.width ?? mapInfo.GridWidth ?? adapter.width;
      const height = params.height ?? mapInfo.GridHeight ?? adapter.height;
      if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1)
        throw Error("Missing map dimensions");
      return {
        mapSizeId,
        mapInfo,
        params: {
          ...params,
          width,
          height,
          mapSize: mapSizeId,
          wrapX: true,
          wrapY: false,
          ...product.latitudeBounds,
        },
      };
    },
    ({ mapSizeId, mapInfo, params }) => {
      const mapSeed =
        requestedSeed ?? requireRuntimeSignedIntSeed(GameplayMap.getRandomSeed(), "Civ7 map seed");
      const { width, height } = params;
      const dimensions = { width, height };
      const program = compileNative(product, {
        mapSeed,
        dimensions,
        latitudeBounds: product.latitudeBounds,
        mapSizeId,
        mapInfo,
        capture: captureCiv7MapGenerationSetup,
      });
      const evidence = {
        mapId: product.id,
        sourceConfigId: launch.sourceConfigId ?? product.id,
        ...mapEvidencePayloadIdentityFor(launch),
        seed: program.plan.setup.mapSeed,
        mapSize: mapSizeId,
        dimensions,
        recipePlan: program.inspect(),
      };
      emitBoundedJsonLog(prefix, "[mapgen-evidence]", evidence);
      let summary: ReturnType<typeof realize> | undefined;
      const adapter = createCiv7Adapter(launch.plotEffectAliases);
      if (adapter.width !== width || adapter.height !== height)
        throw Error("Map dimensions changed after initialization");
      program.run(adapter, {
        emitEvidence: (line) => console.log(line),
        log: (message) => console.log(prefix, message),
        applyEffect(proposal) {
          if (summary) throw Error("Map was already realized");
          const count = mapInfo.NumNaturalWonders;
          if (typeof count !== "number" || !Number.isInteger(count) || count < 0)
            throw Error("No valid map information");
          summary = realize(new MapAdapter(width, height), proposal, count);
        },
      });
      if (summary)
        console.log(
          "[MapGen] generation complete " +
            JSON.stringify({ id: product.id, mapSeed: program.plan.setup.mapSeed, ...summary })
        );
      emitBoundedJsonLog(prefix, "[mapgen-complete]", evidence);
    }
  );
  return Object.freeze({ ...product, ...launch });
}
