/** Concrete map adapter shared by game programs. Never load it in an editor or recipe. */

import type {
  CurrentMapElevationSnapshot,
  CurrentRiverSurface,
  EngineAdapter,
  FeatureData,
  LakeProjectionResult,
  LandmassIdName,
  MapInfo,
  MapInitParams,
  MapSizeId,
  NaturalWonderPlacementOutcome,
  OfficialDiscoveryGenerationResult,
  PlotTagName,
  ResourceCatalogEntry,
  ResourcePlacementIntent,
  ResourcePlacementOutcome,
  RiverCapabilities,
  RiverCapabilityAvailability,
  RiverDirection,
  RiverFinalizationArgs,
  RiverProjectionResult,
  RiverWriteIntent,
  VoronoiUtils,
} from "@civ7/adapter";
import {
  captureCurrentMapElevationSnapshot,
  captureCurrentMapLayer,
  captureCurrentRiverSurface,
  copyElevationIntent,
  deriveRiverProjectionFromCurrentSurface,
} from "@civ7/adapter";
import {
  CIV7_BROWSER_TABLES_V0,
  getNaturalWonderFootprintIndices,
  NO_RESOURCE,
  NO_RIVER_TYPE,
  type OfficialAgeType,
  RIVER_TYPE_MINOR,
  RIVER_TYPE_NAVIGABLE,
} from "@civ7/map-policy";

import { getHexNeighborIndicesOddQ } from "@civ7/mapgen-core/lib/grid";

type NativeWonderIdentity = Readonly<{
  type: string;
  size: number;
  placementClass?: string;
  nameOf: (observed: number) => string | undefined;
}>;

function matchesNativeWonder(identity: NativeWonderIdentity, id: number, noFeature: number) {
  return id !== noFeature && Number.isSafeInteger(id) && identity.nameOf(id) === identity.type;
}

// Civ owns self-orientation and shapes outside the offline model. Walk the connected component
// from the verified anchor, wrapping X only. Stop after one excess matching cell.
function checkNativeWonderCluster(
  map: Pick<EngineAdapter, "width" | "height" | "getFeatureType" | "NO_FEATURE">,
  anchor: number,
  identity: NativeWonderIdentity,
  placementClass: string | undefined
) {
  const { width, height } = map;
  const neighbors = (plot: number) =>
    getHexNeighborIndicesOddQ(plot % width, Math.floor(plot / width), width, height);
  const visited = new Set([anchor]);
  const cluster = [anchor];
  for (const plot of cluster) {
    for (const adjacent of neighbors(plot)) {
      if (visited.has(adjacent)) continue;
      visited.add(adjacent);
      const id = map.getFeatureType(adjacent % width, Math.floor(adjacent / width));
      if (!matchesNativeWonder(identity, id, map.NO_FEATURE)) continue;
      cluster.push(adjacent);
      if (cluster.length > identity.size)
        throw Error("Wonder footprint differs: " + identity.type + " (excess cells)");
    }
  }
  if (cluster.length !== identity.size)
    throw Error(
      "Wonder footprint differs: " +
        identity.type +
        " (" +
        cluster.length +
        "/" +
        identity.size +
        ")"
    );
  // Tile count alone says nothing about the shape of an active mod's wonder.
  if (
    (placementClass === "THREETRIANGLE" || placementClass === "THREETRIANGLEDEEPOCEAN") &&
    !cluster.every((a) => cluster.every((b) => a === b || neighbors(a).includes(b)))
  )
    throw Error("Wonder footprint differs: " + identity.type + " (not triangular)");
}

type FeaturePolicy = Readonly<{
  noLake: boolean;
  minimumElevation?: number;
  placementClass?: string;
  naturalWonderTiles?: number;
  naturalWonderDirection?: number;
}>;

type NaturalWonderReadbackMismatch = Extract<
  NaturalWonderPlacementOutcome,
  { status: "rejected"; reason: "readback-mismatch" }
>;

const FEATURE_POLICIES = CIV7_BROWSER_TABLES_V0.featurePolicies as Record<
  string,
  FeaturePolicy | undefined
>;

// Active content can add a wonder or change its class without changing the browser tables.
// Borrow geometry only from the same placement class. Never borrow another feature's id or direction.
function nativeWonderGeometry(identity: NativeWonderIdentity, direction: number, area: number) {
  const { type, size, placementClass } = identity;
  const index = (CIV7_BROWSER_TABLES_V0.featureTypes as Record<string, number>)[type];
  const snapshot = FEATURE_POLICIES[String(index)];
  const model = placementClass
    ? Object.values(FEATURE_POLICIES).find(
        (row) => row?.naturalWonderTiles && row.placementClass === placementClass
      )
    : snapshot?.naturalWonderTiles
      ? snapshot
      : undefined;
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > area ||
    !Number.isInteger(direction) ||
    direction < -1 ||
    direction > 5 ||
    (model && model.naturalWonderTiles !== size)
  )
    throw Error("Invalid or inconsistent wonder footprint: " + type);
  return model;
}

// Civ7 resolves these absolute module ids in its V8 loader. @civ7/game-api maps the
// same ids to generated official declarations for authoring.
import "/base-standard/maps/map-globals.js";
import { assignAdvancedStartRegions as civ7AssignAdvancedStartRegions } from "/base-standard/maps/assign-advanced-start-region.js";
import {
  assignStartPositions as civ7AssignStartPositions,
  chooseStartSectors as civ7ChooseStartSectors,
} from "/base-standard/maps/assign-starting-plots.js";
import { generateDiscoveries as civ7GenerateDiscoveries } from "/base-standard/maps/discovery-generator.js";
// Elevation terrain generator (lakes/coasts)
import {
  expandCoasts as civ7ExpandCoasts,
  generateLakes as civ7GenerateLakes,
} from "/base-standard/maps/elevation-terrain-generator.js";
// Vanilla Civ7 biomes/features live in feature-biome-generator.js
import {
  addFeatures as civ7AddFeatures,
  designateBiomes as civ7DesignateBiomes,
} from "/base-standard/maps/feature-biome-generator.js";
import { needHumanNearEquator as civ7NeedHumanNearEquator } from "/base-standard/maps/map-utilities.js";
import * as civ7ResourceGeneratorModule from "/base-standard/maps/resource-generator.js";
import { generateSnow as civ7GenerateSnow } from "/base-standard/maps/snow-generator.js";
// Load Voronoi utilities for plate generation.
import { VoronoiUtils as CivVoronoiUtils } from "/base-standard/scripts/voronoi-utils.js";

type Civ7IndexedRow = Readonly<{
  Index?: number;
  $index?: number;
}>;

type Civ7InfoTable<Row> = Readonly<{
  find(predicate: (row: Row) => boolean): Row | undefined;
  lookup(key: MapSizeId): Row | undefined;
}>;

type Civ7GameplayMap = Readonly<{
  getMapSize(): MapSizeId;
  getGridWidth(): number;
  getGridHeight(): number;
  getIndexFromXY(x: number, y: number): number;
  getTerrainType(x: number, y: number): number;
  getBiomeType(x: number, y: number): number;
  getFeatureType(x: number, y: number): number;
  getResourceType(x: number, y: number): number;
  getElevation(x: number, y: number): number;
  getRainfall(x: number, y: number): number;
  getTemperature(x: number, y: number): number;
  getPlotLatitude(x: number, y: number): number;
  getAreaId(x: number, y: number): number;
  isWater(x: number, y: number): boolean;
  isLake(x: number, y: number): boolean;
  isMountain?: (x: number, y: number) => boolean;
  isAdjacentToRivers(x: number, y: number, radius?: number): boolean;
  getRiverType?: (x: number, y: number) => number;
}>;

type Civ7TerrainBuilder = Readonly<{
  setTerrainType(x: number, y: number, terrainType: number): void;
  setBiomeType(x: number, y: number, biomeType: number): void;
  setFeatureType(x: number, y: number, featureData: FeatureData): boolean | void;
  setLandmassRegionId(x: number, y: number, regionId: number): void;
  setRainfall(x: number, y: number, rainfall: number): void;
  setPlotTag(x: number, y: number, tag: number): void;
  addPlotTag(x: number, y: number, tag: number): void;
  canHaveFeature(x: number, y: number, featureType: number): boolean;
  getRandomNumber(max: number, label: string): number;
  validateAndFixTerrain(): void;
  stampContinents(): void;
  setElevation?: (values: number[]) => void;
  generateCliffsFromElevation?: () => void;
  setRiverInfo?: (x: number, y: number, direction: number, riverType: number) => void;
  finalizeRivers?: (
    aesthetic: boolean,
    percent: number,
    minLength: number,
    upstream: number
  ) => void;
  modelRivers(minLength: number, maxLength: number, navigableTerrain: number): void;
  storeWaterData(): void;
}>;

type Civ7GameInfo = Readonly<{
  Maps?: Pick<Civ7InfoTable<MapInfo>, "lookup">;
  Terrains?: Pick<Civ7InfoTable<Civ7IndexedRow & Readonly<{ TerrainType?: string }>>, "find">;
  Biomes?: Pick<Civ7InfoTable<Civ7IndexedRow & Readonly<{ BiomeType?: string }>>, "find">;
  Features?: Pick<Civ7InfoTable<Civ7IndexedRow & Readonly<{ FeatureType?: string }>>, "find">;
  PlotEffects?: Pick<Civ7InfoTable<Civ7IndexedRow & Readonly<{ PlotEffectType?: string }>>, "find">;
}>;

// These declarations are private to the in-engine realization. They describe
// only the host members this module invokes and do not create shared ambient authority.
declare const GameplayMap: Civ7GameplayMap;
declare const TerrainBuilder: Civ7TerrainBuilder;
declare const GameInfo: Civ7GameInfo;
declare const MapPlotEffects: Readonly<{
  getPlotEffectTypesContainingTags(tags: string[]): number[];
  addPlotEffect(index: number, plotEffectType: number): void;
  hasPlotEffect(index: number, plotEffectType: number): boolean;
}>;
declare const AreaBuilder: Readonly<{ recalculateAreas(): void }>;
declare const FractalBuilder: Readonly<{
  create(fractalId: number, width: number, height: number, grain: number, flags: number): void;
  getHeight(fractalId: number, x: number, y: number): number;
}>;
declare const PlotTags: Readonly<Record<string, number>>;
declare const FeatureTypes: Readonly<Record<string, number>>;
declare const LandmassRegion: Readonly<Record<string, number>>;
declare const DirectionTypes: Readonly<Record<string, unknown>>;
declare const RiverTypes: Readonly<Record<string, unknown>>;
declare const engine: Readonly<{ call(method: string, ...args: unknown[]): unknown }>;

const NATIVE_RIVER_DIRECTIONS: Readonly<Record<RiverDirection, string>> = {
  EAST: "DIRECTION_EAST",
  NORTHEAST: "DIRECTION_NORTHEAST",
  NORTHWEST: "DIRECTION_NORTHWEST",
  WEST: "DIRECTION_WEST",
  SOUTHWEST: "DIRECTION_SOUTHWEST",
  SOUTHEAST: "DIRECTION_SOUTHEAST",
};
const MAX_NATIVE_RIVER_INTEGER = 0x7fffffff;

function nativeRiverWriterAvailability(): RiverCapabilityAvailability {
  if (
    typeof TerrainBuilder === "undefined" ||
    !TerrainBuilder ||
    typeof TerrainBuilder.setRiverInfo !== "function"
  ) {
    return { status: "unavailable", reason: "TerrainBuilder.setRiverInfo is unavailable." };
  }
  const missing = [
    ...Object.values(NATIVE_RIVER_DIRECTIONS).map(
      (name) =>
        [
          `DirectionTypes.${name}`,
          typeof DirectionTypes === "undefined" || !DirectionTypes
            ? undefined
            : DirectionTypes[name],
        ] as const
    ),
    ...["RIVER_MINOR", "RIVER_NAVIGABLE"].map(
      (name) =>
        [
          `RiverTypes.${name}`,
          typeof RiverTypes === "undefined" || !RiverTypes ? undefined : RiverTypes[name],
        ] as const
    ),
  ].filter(
    ([, value]) =>
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < -0x80000000 ||
      value > MAX_NATIVE_RIVER_INTEGER
  );
  return missing.length
    ? {
        status: "unavailable",
        reason: `Native river enum integers are unavailable: ${missing.map(([name]) => name).join(", ")}.`,
      }
    : { status: "available" };
}

/**
 * Production adapter wrapping GameplayMap, TerrainBuilder, AreaBuilder, FractalBuilder
 */
export class Civ7Adapter implements EngineAdapter {
  readonly width: number;
  readonly height: number;
  private readonly plotEffectAliases?: ReadonlyMap<string, string>;

  constructor(width: number, height: number, plotEffectAliases?: Readonly<Record<string, string>>) {
    this.width = width;
    this.height = height;
    if (plotEffectAliases) this.plotEffectAliases = new Map(Object.entries(plotEffectAliases));
  }

  /**
   * Emits a warning through the richest console surface supported by the
   * active Civ7 host. Map-generation isolates expose `console.log` without
   * necessarily exposing `console.warn`.
   */
  emitRuntimeWarning(message: string): void {
    const sink = console as unknown as {
      warn?: (runtimeMessage: string) => void;
      log: (runtimeMessage: string) => void;
    };
    if (typeof sink.warn === "function") {
      sink.warn(message);
      return;
    }
    sink.log(`[warn] ${message}`);
  }

  private countPlacedResources(): number {
    const noResource = this.NO_RESOURCE | 0;
    let count = 0;
    const { width, height } = this;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if ((this.getResourceType(x, y) | 0) !== noResource) count += 1;
      }
    }
    return count;
  }

  // === MAP INIT / MAP INFO ===

  getMapSizeId(): MapSizeId {
    // GameplayMap.getMapSize() is the canonical map-size selection id from game settings.
    return GameplayMap.getMapSize();
  }

  lookupMapInfo(mapSizeId: MapSizeId): MapInfo | null {
    if (!GameInfo?.Maps?.lookup) return null;

    const key: MapSizeId =
      typeof mapSizeId === "string" && /^[0-9]+$/.test(mapSizeId) ? Number(mapSizeId) : mapSizeId;

    const primary = GameInfo.Maps.lookup(key);
    const fallback = key !== mapSizeId ? GameInfo.Maps.lookup(mapSizeId) : undefined;

    return ((primary ?? fallback) as MapInfo | undefined) ?? null;
  }

  setMapInitData(params: MapInitParams): void {
    engine.call("SetMapInitData", params);
  }

  // === TERRAIN READS ===

  isWater(x: number, y: number): boolean {
    return GameplayMap.isWater(x, y);
  }

  isLake(x: number, y: number): boolean {
    return GameplayMap.isLake(x, y);
  }

  getAreaId(x: number, y: number): number {
    return GameplayMap.getAreaId(x, y);
  }

  isMountain(x: number, y: number): boolean {
    if (typeof GameplayMap.isMountain === "function") {
      return GameplayMap.isMountain(x, y);
    }
    // Fallback: check elevation >= 500
    return GameplayMap.getElevation(x, y) >= 500;
  }

  isAdjacentToRivers(x: number, y: number, radius = 1): boolean {
    return GameplayMap.isAdjacentToRivers(x, y, radius);
  }

  getRiverType(x: number, y: number): number {
    const map = GameplayMap as unknown as {
      getRiverType?: (x: number, y: number) => number;
    };
    const riverTypes = (
      globalThis as typeof globalThis & {
        RiverTypes?: Record<string, number>;
      }
    ).RiverTypes;
    const noRiverType =
      typeof riverTypes?.NO_RIVER === "number" ? riverTypes.NO_RIVER | 0 : NO_RIVER_TYPE;
    return typeof map.getRiverType === "function" ? map.getRiverType(x, y) | 0 : noRiverType;
  }

  isRiver(x: number, y: number): boolean {
    const map = GameplayMap as unknown as {
      isRiver?: (x: number, y: number) => boolean;
    };
    if (typeof map.isRiver === "function") return map.isRiver(x, y);
    const riverTypes = (
      globalThis as typeof globalThis & {
        RiverTypes?: Record<string, number>;
      }
    ).RiverTypes;
    const noRiverType =
      typeof riverTypes?.NO_RIVER === "number" ? riverTypes.NO_RIVER | 0 : NO_RIVER_TYPE;
    return this.getRiverType(x, y) !== noRiverType;
  }

  isNavigableRiver(x: number, y: number): boolean {
    const map = GameplayMap as unknown as {
      isNavigableRiver?: (x: number, y: number) => boolean;
    };
    if (typeof map.isNavigableRiver === "function") return map.isNavigableRiver(x, y);
    const riverTypes = (
      globalThis as typeof globalThis & {
        RiverTypes?: Record<string, number>;
      }
    ).RiverTypes;
    const navigableRiverType =
      typeof riverTypes?.RIVER_NAVIGABLE === "number"
        ? riverTypes.RIVER_NAVIGABLE
        : RIVER_TYPE_NAVIGABLE;
    return this.getRiverType(x, y) === navigableRiverType;
  }

  getElevation(x: number, y: number): number {
    return GameplayMap.getElevation(x, y);
  }

  getTerrainType(x: number, y: number): number {
    return GameplayMap.getTerrainType(x, y);
  }

  getTerrainTypeIndex(name: string): number {
    const terrains = GameInfo?.Terrains;
    if (!terrains) return -1;
    const terrain = terrains.find((t) => t.TerrainType === name) as
      | { Index?: number; $index?: number }
      | undefined;
    if (typeof terrain?.Index === "number") return terrain.Index;
    if (typeof terrain?.$index === "number") return terrain.$index;
    return -1;
  }

  getRainfall(x: number, y: number): number {
    return GameplayMap.getRainfall(x, y);
  }

  getTemperature(x: number, y: number): number {
    return GameplayMap.getTemperature(x, y);
  }

  getLatitude(x: number, y: number): number {
    return GameplayMap.getPlotLatitude(x, y);
  }

  // === TERRAIN WRITES ===

  setTerrainType(x: number, y: number, terrainType: number): void {
    TerrainBuilder.setTerrainType(x, y, terrainType);
  }

  setRainfall(x: number, y: number, rainfall: number): void {
    TerrainBuilder.setRainfall(x, y, rainfall);
  }

  setLandmassRegionId(x: number, y: number, regionId: number): void {
    TerrainBuilder.setLandmassRegionId(x, y, regionId);
  }

  setLandmassId(x: number, y: number, regionId: number): void {
    this.setLandmassRegionId(x, y, regionId);
  }

  addPlotTag(x: number, y: number, plotTag: number): void {
    TerrainBuilder.addPlotTag(x, y, plotTag);
  }

  setPlotTag(x: number, y: number, plotTag: number): void {
    TerrainBuilder.setPlotTag(x, y, plotTag);
  }

  getPlotTagId(name: PlotTagName): number {
    if (typeof PlotTags === "undefined") {
      throw new Error(`[Adapter] PlotTags global is unavailable (PLOT_TAG_${name}).`);
    }
    const value = (PlotTags as Record<string, number>)[`PLOT_TAG_${name}`];
    if (typeof value !== "number") {
      throw new Error(`[Adapter] PlotTags missing PLOT_TAG_${name}.`);
    }
    return value;
  }

  getLandmassId(name: LandmassIdName): number {
    if (typeof LandmassRegion === "undefined") {
      throw new Error(`[Adapter] LandmassRegion global is unavailable (LANDMASS_REGION_${name}).`);
    }
    const value = (LandmassRegion as Record<string, number>)[`LANDMASS_REGION_${name}`];
    if (typeof value !== "number") {
      throw new Error(`[Adapter] LandmassRegion missing LANDMASS_REGION_${name}.`);
    }
    return value;
  }

  // === FEATURE READS/WRITES ===

  getFeatureType(x: number, y: number): number {
    return GameplayMap.getFeatureType(x, y);
  }

  setFeatureType(x: number, y: number, featureData: FeatureData): void {
    TerrainBuilder.setFeatureType(x, y, featureData);
  }

  canHaveFeature(x: number, y: number, featureType: number): boolean {
    return TerrainBuilder.canHaveFeature(x, y, featureType);
  }

  canHaveFeatureParam(x: number, y: number, featureData: FeatureData): boolean {
    const tb = TerrainBuilder as unknown as {
      canHaveFeatureParam?: (
        x: number,
        y: number,
        featureType: number,
        featureData: FeatureData
      ) => boolean;
    };
    if (typeof tb.canHaveFeatureParam !== "function") {
      return this.canHaveFeature(x, y, featureData.Feature);
    }
    return tb.canHaveFeatureParam(x, y, featureData.Feature, featureData);
  }

  get NO_RESOURCE(): number {
    return NO_RESOURCE;
  }

  getResourceType(x: number, y: number): number {
    return GameplayMap.getResourceType(x, y);
  }

  setResourceType(x: number, y: number, resourceType: number): void {
    const rb = (
      globalThis as typeof globalThis & {
        ResourceBuilder?: {
          setResourceType?: (x: number, y: number, resourceType: number) => void;
        };
      }
    ).ResourceBuilder;
    if (!rb?.setResourceType) {
      throw new Error("[Adapter] ResourceBuilder.setResourceType is unavailable.");
    }
    rb.setResourceType(x, y, resourceType);
  }

  canHaveResource(x: number, y: number, resourceType: number): boolean {
    if ((resourceType | 0) === (this.NO_RESOURCE | 0)) return false;
    const rb = (
      globalThis as typeof globalThis & {
        ResourceBuilder?: {
          canHaveResource?: (
            x: number,
            y: number,
            resourceType: number,
            ignoreWeight?: boolean
          ) => boolean;
        };
      }
    ).ResourceBuilder;
    if (!rb?.canHaveResource) {
      throw new Error("[Adapter] ResourceBuilder.canHaveResource is unavailable.");
    }
    return rb.canHaveResource(x, y, resourceType, false);
  }

  /** Query Civ7's live, leader-aware resource requirement policy for a symbolic age. */
  isResourceRequiredForAge(resourceTypeId: number, ageType: OfficialAgeType): boolean | null {
    return queryCiv7ResourceRequirementForAge(
      globalThis as unknown as Civ7ResourceAgePolicyRuntime,
      resourceTypeId,
      ageType
    );
  }

  getResourceCatalog(): ResourceCatalogEntry[] {
    // Live runtime catalog: GameInfo.Resources stays behind the adapter so
    // recipe-layer telemetry never reads engine globals directly.
    const table = (globalThis as { GameInfo?: { Resources?: Iterable<unknown> } }).GameInfo
      ?.Resources;
    if (!table) return [];
    const rows: ResourceCatalogEntry[] = [];
    for (const raw of table) {
      const row = raw as {
        Index?: unknown;
        $index?: unknown;
        ResourceType?: unknown;
        ResourceClassType?: unknown;
        Name?: unknown;
      };
      const index =
        typeof row.Index === "number" && Number.isFinite(row.Index)
          ? Math.trunc(row.Index)
          : typeof row.$index === "number" && Number.isFinite(row.$index)
            ? Math.trunc(row.$index)
            : null;
      const resourceType =
        typeof row.ResourceType === "string" && row.ResourceType.length > 0
          ? row.ResourceType
          : null;
      if (index === null || resourceType === null) continue;
      rows.push({
        index,
        resourceType,
        resourceClassType:
          typeof row.ResourceClassType === "string" && row.ResourceClassType.length > 0
            ? row.ResourceClassType
            : null,
        name: typeof row.Name === "string" && row.Name.length > 0 ? row.Name : null,
      });
    }
    return rows.sort((a, b) => a.index - b.index);
  }

  placeResourceIntent(intent: ResourcePlacementIntent): ResourcePlacementOutcome {
    // D4 placement reconciliation treats Civ7 feasibility as adapter-owned.
    // The recipe supplies deterministic intent; this boundary translates it
    // into an engine write plus readback evidence without falling back to the
    // aggregate official resource generator.
    const { width, height } = this;
    const plotIndex = Number.isFinite(intent.plotIndex) ? Math.trunc(intent.plotIndex) : -1;
    const resourceType = Number.isFinite(intent.resourceType)
      ? Math.trunc(intent.resourceType)
      : this.NO_RESOURCE;
    const y = width > 0 ? Math.trunc(plotIndex / width) : -1;
    const x = width > 0 ? plotIndex - y * width : -1;

    if (plotIndex < 0 || x < 0 || y < 0 || x >= width || y >= height) {
      return { status: "rejected", plotIndex, x, y, resourceType, reason: "out-of-bounds" };
    }
    if (resourceType < 0 || resourceType === (this.NO_RESOURCE | 0)) {
      return { status: "rejected", plotIndex, x, y, resourceType, reason: "invalid-resource-type" };
    }
    if (!this.canHaveResource(x, y, resourceType)) {
      return {
        status: "rejected",
        plotIndex,
        x,
        y,
        resourceType,
        reason: "cannot-have-resource",
        observedResourceType: this.getResourceType(x, y),
      };
    }

    this.setResourceType(x, y, resourceType);
    const observedResourceType = this.getResourceType(x, y);
    if ((observedResourceType | 0) !== (resourceType | 0)) {
      return {
        status: "mismatch",
        plotIndex,
        x,
        y,
        resourceType,
        reason: "wrong-resource-type",
        observedResourceType,
      };
    }
    return { status: "placed", plotIndex, x, y, resourceType, observedResourceType };
  }

  // === PLOT EFFECTS ===

  getPlotEffectTypesContainingTags(tags: string[]): number[] {
    if (typeof MapPlotEffects === "undefined") {
      throw new Error("[Adapter] MapPlotEffects global is unavailable.");
    }
    const result = MapPlotEffects.getPlotEffectTypesContainingTags(tags);
    return Array.isArray(result) ? result : [];
  }

  getPlotEffectTypeIndex(name: string): number {
    const plotEffects = GameInfo?.PlotEffects;
    if (!plotEffects) return -1;

    const upper = name.toUpperCase();
    const key = upper.startsWith("PLOTEFFECT_") ? upper : `PLOTEFFECT_${upper}`;
    // An aliased effect must resolve in its own mod even when another mod supplies the original.
    const effectType = this.plotEffectAliases?.get(key) ?? key;
    const effect = plotEffects.find((entry) => entry.PlotEffectType === effectType);

    if (typeof effect?.Index === "number") return effect.Index;
    if (typeof effect?.$index === "number") return effect.$index;
    return -1;
  }

  addPlotEffect(x: number, y: number, plotEffectType: number): void {
    if (typeof MapPlotEffects === "undefined") {
      throw new Error("[Adapter] MapPlotEffects global is unavailable.");
    }
    const index = GameplayMap.getIndexFromXY(x, y);
    MapPlotEffects.addPlotEffect(index, plotEffectType);
  }

  hasPlotEffect(x: number, y: number, plotEffectType: number): boolean {
    if (typeof MapPlotEffects === "undefined") {
      throw new Error("[Adapter] MapPlotEffects global is unavailable.");
    }
    const index = GameplayMap.getIndexFromXY(x, y);
    return MapPlotEffects.hasPlotEffect(index, plotEffectType);
  }

  // === RANDOM NUMBER GENERATION ===

  getRandomNumber(max: number, label: string): number {
    return TerrainBuilder.getRandomNumber(max, label);
  }

  // === UTILITIES ===

  getVoronoiUtils(): VoronoiUtils {
    return CivVoronoiUtils as unknown as VoronoiUtils;
  }

  validateAndFixTerrain(): void {
    TerrainBuilder.validateAndFixTerrain();
  }

  recalculateAreas(): void {
    AreaBuilder.recalculateAreas();
  }

  createFractal(
    fractalId: number,
    width: number,
    height: number,
    grain: number,
    flags: number
  ): void {
    FractalBuilder.create(fractalId, width, height, grain, flags);
  }

  getFractalHeight(fractalId: number, x: number, y: number): number {
    return FractalBuilder.getHeight(fractalId, x, y);
  }

  stampContinents(): void {
    TerrainBuilder.stampContinents();
  }

  setElevation(values: readonly number[]): void {
    const snapshot = copyElevationIntent(values, this.width, this.height);
    if (
      typeof TerrainBuilder === "undefined" ||
      typeof TerrainBuilder.setElevation !== "function"
    ) {
      throw new Error("[Adapter] TerrainBuilder.setElevation is unavailable.");
    }
    TerrainBuilder.setElevation(snapshot);
  }

  generateCliffsFromElevation(): void {
    if (
      typeof TerrainBuilder === "undefined" ||
      typeof TerrainBuilder.generateCliffsFromElevation !== "function"
    ) {
      throw new Error("[Adapter] TerrainBuilder.generateCliffsFromElevation is unavailable.");
    }
    TerrainBuilder.generateCliffsFromElevation();
  }

  readCurrentMapElevationSnapshot(): CurrentMapElevationSnapshot {
    return captureCurrentMapElevationSnapshot({
      source: "native",
      width: this.width,
      height: this.height,
      read:
        typeof GameplayMap !== "undefined" && typeof GameplayMap.getElevation === "function"
          ? (x, y) => this.getElevation(x, y)
          : undefined,
    });
  }

  getRiverCapabilities(): RiverCapabilities {
    return {
      source: "native",
      setRiverInfo: nativeRiverWriterAvailability(),
      finalizeRivers:
        typeof TerrainBuilder !== "undefined" &&
        TerrainBuilder &&
        typeof TerrainBuilder.finalizeRivers === "function"
          ? { status: "available" }
          : { status: "unavailable", reason: "TerrainBuilder.finalizeRivers is unavailable." },
      riverTypeReadback:
        typeof GameplayMap !== "undefined" &&
        GameplayMap &&
        typeof GameplayMap.getRiverType === "function"
          ? { status: "available" }
          : { status: "unavailable", reason: "GameplayMap.getRiverType is unavailable." },
    };
  }

  setRiverInfo(intent: RiverWriteIntent): void {
    if (!intent || typeof intent !== "object" || Array.isArray(intent))
      throw new TypeError("[Adapter] River write intent must be an object.");
    const { x, y, direction, riverClass } = intent;
    if (
      ![this.width, this.height].every(
        (value) => Number.isInteger(value) && value > 0 && value <= MAX_NATIVE_RIVER_INTEGER
      )
    )
      throw new RangeError("[Adapter] River dimensions must be positive signed-32-bit integers.");
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= this.width ||
      y >= this.height
    )
      throw new RangeError("[Adapter] River coordinates must be in-bounds integers.");
    if (
      typeof direction !== "string" ||
      !Object.prototype.hasOwnProperty.call(NATIVE_RIVER_DIRECTIONS, direction)
    )
      throw new TypeError("[Adapter] River direction must be a geographic symbol.");
    if (riverClass !== "MINOR" && riverClass !== "NAVIGABLE")
      throw new TypeError("[Adapter] River class must be MINOR or NAVIGABLE.");
    const availability = nativeRiverWriterAvailability();
    if (availability.status === "unavailable") throw new Error(`[Adapter] ${availability.reason}`);
    TerrainBuilder.setRiverInfo!(
      x,
      y,
      DirectionTypes[NATIVE_RIVER_DIRECTIONS[direction]] as number,
      RiverTypes[riverClass === "MINOR" ? "RIVER_MINOR" : "RIVER_NAVIGABLE"] as number
    );
  }

  finalizeRivers(args: RiverFinalizationArgs): void {
    if (!Array.isArray(args) || args.length !== 4 || typeof args[0] !== "boolean")
      throw new TypeError(
        "[Adapter] River finalization requires [boolean, percent, minLength, upstream]."
      );
    for (const [offset, value] of args.slice(1).entries()) {
      const max = offset === 0 ? 100 : MAX_NATIVE_RIVER_INTEGER;
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > max)
        throw new RangeError(
          `[Adapter] River finalization argument ${offset + 1} must be an integer in [0, ${max}].`
        );
    }
    if (
      typeof TerrainBuilder === "undefined" ||
      !TerrainBuilder ||
      typeof TerrainBuilder.finalizeRivers !== "function"
    )
      throw new Error("[Adapter] TerrainBuilder.finalizeRivers is unavailable.");
    TerrainBuilder.finalizeRivers(args[0], args[1], args[2], args[3]);
  }

  modelRivers(minLength: number, maxLength: number, navigableTerrain: number): void {
    TerrainBuilder.modelRivers(minLength, maxLength, navigableTerrain);
  }

  storeWaterData(): void {
    TerrainBuilder.storeWaterData();
  }

  /** Reads current Civ7 terrain ids into fresh row-major full-width storage. */
  readCurrentMapTerrainTypes(): Int32Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int32Array,
      (x, y) => this.getTerrainType(x, y) | 0
    );
  }

  /** Reads current Civ7 elevations into fresh row-major signed storage. */
  readCurrentMapElevations(): Int16Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int16Array,
      (x, y) => this.getElevation(x, y) | 0
    );
  }

  /** Reads current Civ7 biome ids into fresh row-major full-width storage. */
  readCurrentMapBiomeTypes(): Int32Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int32Array,
      (x, y) => this.getBiomeType(x, y) | 0
    );
  }

  /** Reads current Civ7 feature ids into fresh row-major full-width storage. */
  readCurrentMapFeatureTypes(): Int32Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int32Array,
      (x, y) => this.getFeatureType(x, y) | 0
    );
  }

  /** Reads Civ7's current water classification into a fresh row-major byte mask. */
  readCurrentMapWaterMask(): Uint8Array {
    return captureCurrentMapLayer(this.width, this.height, Uint8Array, (x, y) =>
      this.isWater(x, y) ? 1 : 0
    );
  }

  /** Reads Civ7's current lake classification into a fresh row-major byte mask. */
  readCurrentMapLakeMask(): Uint8Array {
    return captureCurrentMapLayer(this.width, this.height, Uint8Array, (x, y) =>
      this.isLake(x, y) ? 1 : 0
    );
  }

  /** Reads Civ7's current area ids into fresh row-major full-width storage. */
  readCurrentMapAreaIds(): Int32Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int32Array,
      (x, y) => this.getAreaId(x, y) | 0
    );
  }

  /**
   * Reads detached terrain and river classifications from current Civ7 engine state.
   * River metadata stays distinct from navigable-river terrain because either signal can exist
   * independently in the embedded runtime.
   */
  readCurrentRiverSurface(): CurrentRiverSurface {
    const { width, height } = this;
    const riverTypes = (
      globalThis as typeof globalThis & {
        RiverTypes?: Record<string, number>;
      }
    ).RiverTypes;
    const noRiverType =
      typeof riverTypes?.NO_RIVER === "number" ? riverTypes.NO_RIVER | 0 : NO_RIVER_TYPE;
    const minorRiverType =
      typeof riverTypes?.RIVER_MINOR === "number" ? riverTypes.RIVER_MINOR | 0 : RIVER_TYPE_MINOR;
    const navigableRiverType =
      typeof riverTypes?.RIVER_NAVIGABLE === "number"
        ? riverTypes.RIVER_NAVIGABLE | 0
        : RIVER_TYPE_NAVIGABLE;
    const gameplayMap = GameplayMap as unknown as {
      getRiverType?: (x: number, y: number) => number;
    };
    const typeReadbackSupported = typeof gameplayMap.getRiverType === "function";

    return captureCurrentRiverSurface({
      width,
      height,
      noRiverType,
      minorRiverType,
      navigableRiverType,
      navigableRiverTerrainType: this.getTerrainTypeIndex("TERRAIN_NAVIGABLE_RIVER") | 0,
      typeReadbackSupported,
      unsupportedReason: typeReadbackSupported
        ? "Native Civ river-type metadata readback is available after TerrainBuilder.modelRivers; exact Hydrology minor-river parity must be proven by comparing planned minor intent to engineMinorRiverMask."
        : "Native Civ minor-river metadata readback is unavailable in this runtime; exact Hydrology minor-river parity cannot be proven from readCurrentRiverSurface.",
      getTerrainType: (x, y) => this.getTerrainType(x, y),
      getRiverType: (x, y) => this.getRiverType(x, y),
      isRiver: (x, y) => this.isRiver(x, y),
      isNavigableRiver: (x, y) => this.isNavigableRiver(x, y),
    });
  }

  readRiverProjection(
    width: number,
    height: number,
    plannedNavigableRiverMask: ArrayLike<number>
  ): RiverProjectionResult {
    if (width !== this.width || height !== this.height) {
      throw new Error(
        `[Civ7Adapter] River projection dimensions ${width}x${height} do not match the current map ${this.width}x${this.height}.`
      );
    }
    return deriveRiverProjectionFromCurrentSurface(
      this.readCurrentRiverSurface(),
      plannedNavigableRiverMask,
      "Civ7Adapter"
    );
  }

  generateLakes(width: number, height: number, tilesPerLake: number): void {
    civ7GenerateLakes(width, height, tilesPerLake);
  }

  /**
   * Materialize MapGen's lake intent through Civ7 terrain APIs.
   *
   * The engine boundary refreshes area and water caches immediately after
   * stamping because downstream Civ7 checks often read cached topology rather
   * than raw terrain edits.
   */
  stampLakes(width: number, height: number, lakeMask: Uint8Array): LakeProjectionResult {
    const expectedSize = Math.max(0, (width | 0) * (height | 0));
    if (lakeMask.length !== expectedSize) {
      throw new Error(
        `[Civ7Adapter] Invalid lake mask length for stampLakes (expected ${expectedSize}, got ${lakeMask.length}).`
      );
    }

    const lakeTerrain = this.getTerrainTypeIndex("TERRAIN_COAST");
    if (lakeTerrain < 0) {
      throw new Error("[Civ7Adapter] Cannot stamp lakes: TERRAIN_COAST terrain id is unavailable.");
    }

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (lakeMask[idx] !== 1) continue;
        this.setTerrainType(x, y, lakeTerrain);
      }
    }

    this.recalculateAreas();
    this.storeWaterData();

    return this.readLakeProjection(width, height, lakeMask, lakeTerrain);
  }

  /**
   * Read back what the engine accepted so projection diagnostics remain evidence,
   * not the source of lake truth. Terrain, water, lake classification, area, and
   * elevation are captured together because Civ7 updates those surfaces through
   * separate caches and a visual lake failure can hide behind a simple water mask.
   */
  private readLakeProjection(
    width: number,
    height: number,
    plannedLakeMask: Uint8Array,
    lakeTerrain: number
  ): LakeProjectionResult {
    const size = Math.max(0, (width | 0) * (height | 0));
    const stampedLakeMask = new Uint8Array(size);
    const rejectedLakeMask = new Uint8Array(size);
    const engineTerrain = new Int32Array(size);
    const engineWaterMask = new Uint8Array(size);
    const engineLakeMask = new Uint8Array(size);
    const engineAreaId = new Int32Array(size);
    const engineElevation = new Int16Array(size);
    const terrainMismatchMask = new Uint8Array(size);
    const nonWaterMask = new Uint8Array(size);
    const nonLakeMask = new Uint8Array(size);
    let plannedLakeTileCount = 0;
    let stampedLakeTileCount = 0;
    let rejectedLakeTileCount = 0;
    let terrainMismatchTileCount = 0;
    let nonWaterTileCount = 0;
    let nonLakeTileCount = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        const terrain = this.getTerrainType(x, y) | 0;
        const isWater = this.isWater(x, y);
        const isLake = this.isLake(x, y);
        engineTerrain[idx] = terrain;
        engineWaterMask[idx] = isWater ? 1 : 0;
        engineLakeMask[idx] = isLake ? 1 : 0;
        engineAreaId[idx] = this.getAreaId(x, y) | 0;
        engineElevation[idx] = Math.max(-32768, Math.min(32767, this.getElevation(x, y) | 0));
        if (plannedLakeMask[idx] !== 1) continue;
        plannedLakeTileCount += 1;
        if (terrain !== lakeTerrain) {
          terrainMismatchMask[idx] = 1;
          terrainMismatchTileCount += 1;
        }
        if (!isWater) {
          nonWaterMask[idx] = 1;
          nonWaterTileCount += 1;
        }
        if (!isLake) {
          nonLakeMask[idx] = 1;
          nonLakeTileCount += 1;
        }
        if (isWater) {
          stampedLakeMask[idx] = 1;
          stampedLakeTileCount += 1;
        } else {
          rejectedLakeMask[idx] = 1;
          rejectedLakeTileCount += 1;
        }
      }
    }

    return {
      width,
      height,
      plannedLakeMask,
      stampedLakeMask,
      rejectedLakeMask,
      engineTerrain,
      engineWaterMask,
      engineLakeMask,
      engineAreaId,
      engineElevation,
      terrainMismatchMask,
      nonWaterMask,
      nonLakeMask,
      plannedLakeTileCount,
      stampedLakeTileCount,
      rejectedLakeTileCount,
      terrainMismatchTileCount,
      nonWaterTileCount,
      nonLakeTileCount,
    };
  }

  expandCoasts(width: number, height: number): void {
    civ7ExpandCoasts(width, height);
  }

  // === BIOMES ===

  designateBiomes(width: number, height: number): void {
    civ7DesignateBiomes(width, height);
  }

  getBiomeGlobal(name: string): number {
    const biomes = GameInfo?.Biomes;
    if (!biomes) return -1;

    const biomeType = name.toUpperCase().startsWith("BIOME_")
      ? name.toUpperCase()
      : `BIOME_${name.toUpperCase()}`;

    const biome = biomes.find((b) => b.BiomeType === biomeType) as
      | { Index?: number; $index?: number }
      | undefined;

    if (typeof biome?.Index === "number") return biome.Index;
    if (typeof biome?.$index === "number") return biome.$index;
    return -1;
  }

  setBiomeType(x: number, y: number, biomeId: number): void {
    TerrainBuilder.setBiomeType(x, y, biomeId);
  }

  getBiomeType(x: number, y: number): number {
    return GameplayMap.getBiomeType(x, y);
  }

  // === FEATURES (extended) ===

  addFeatures(width: number, height: number): void {
    civ7AddFeatures(width, height);
  }

  getFeatureTypeIndex(name: string): number {
    // GameInfo.Features is an iterable table of feature definitions
    // Each has a FeatureType string and an Index number
    const features = GameInfo?.Features;
    if (!features) return -1;

    // Use the find method from GameInfoTable interface
    const feature = features.find((f) => f.FeatureType === name) as {
      Index?: number;
      $index?: number;
    } | null;

    if (typeof feature?.Index === "number") return feature.Index;
    if (typeof feature?.$index === "number") return feature.$index;
    return -1;
  }

  get NO_FEATURE(): number {
    // Use the engine's actual sentinel value for parity
    // Falls back to -1 if FeatureTypes isn't available (e.g., in tests)
    return typeof FeatureTypes !== "undefined" && "NO_FEATURE" in FeatureTypes
      ? FeatureTypes.NO_FEATURE
      : -1;
  }

  // === PLACEMENT ===

  stampNaturalWonder(
    x: number,
    y: number,
    featureType: number,
    direction: number,
    elevation?: number
  ): boolean {
    return this.placeNaturalWonder(x, y, featureType, direction, elevation).status === "placed";
  }

  placeNaturalWonder(
    x: number,
    y: number,
    featureType: number,
    direction: number,
    elevation?: number,
    identity?: NativeWonderIdentity
  ): NaturalWonderPlacementOutcome {
    const plotIndex = y * this.width + x;
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
      return {
        status: "rejected",
        plotIndex,
        x,
        y,
        featureType,
        direction,
        reason: "out-of-bounds",
      };
    }
    const resolvedElevation = Number.isFinite(elevation)
      ? (elevation as number)
      : GameplayMap.getElevation(x, y);
    const featureParam: FeatureData = {
      Feature: featureType,
      Direction: direction,
      Elevation: resolvedElevation,
    };
    // Standard uses a numeric policy id throughout. The native wonder table supplies
    // a hash for writing and the map may return a different local index on readback.
    if (
      identity &&
      (typeof identity.type !== "string" ||
        !identity.type.trim() ||
        !Number.isSafeInteger(featureType) ||
        featureType === this.NO_FEATURE)
    ) {
      throw Error("Invalid native wonder identity");
    }
    const policy = identity
      ? nativeWonderGeometry(identity, direction, this.width * this.height)
      : FEATURE_POLICIES[String(featureType | 0)];
    const engineGeometry = identity && (!policy || direction === -1);
    const footprint = engineGeometry
      ? [plotIndex]
      : getNaturalWonderFootprintIndices({
          x,
          y,
          width: this.width,
          height: this.height,
          policy: policy ?? {},
          direction,
        });
    if (!footprint) {
      return {
        status: "rejected",
        plotIndex,
        x,
        y,
        featureType,
        direction,
        elevation: resolvedElevation,
        reason: "unsupported-footprint",
      };
    }
    if (!this.canHaveFeatureParam(x, y, featureParam)) {
      return {
        status: "rejected",
        plotIndex,
        x,
        y,
        featureType,
        direction,
        elevation: resolvedElevation,
        reason: "can-have-feature-param-false",
      };
    }
    const setResult = TerrainBuilder.setFeatureType(x, y, featureParam) as unknown;
    if (setResult === false) {
      return {
        status: "rejected",
        plotIndex,
        x,
        y,
        featureType,
        direction,
        elevation: resolvedElevation,
        reason: "set-feature-false",
      };
    }
    const readFootprintCell = (plotIndex: number) => {
      const fy = Math.trunc(plotIndex / this.width);
      const fx = plotIndex - fy * this.width;
      const observed = GameplayMap.getFeatureType(fx, fy);
      return {
        plotIndex,
        observedFeatureType: identity ? observed : observed | 0,
      };
    };
    const [firstFootprintPlotIndex, ...remainingFootprintPlotIndices] = footprint;
    const expectedFootprintReadback: NaturalWonderReadbackMismatch["expectedFootprintReadback"] = [
      readFootprintCell(firstFootprintPlotIndex),
      ...remainingFootprintPlotIndices.map(readFootprintCell),
    ];
    const matches = (cell: { observedFeatureType: number }) =>
      identity
        ? matchesNativeWonder(identity, cell.observedFeatureType, this.NO_FEATURE)
        : cell.observedFeatureType === (featureType | 0);
    for (const readback of expectedFootprintReadback) {
      if (!matches(readback)) {
        const matchingFootprintCells = expectedFootprintReadback.filter(matches).length;
        return {
          status: "rejected",
          plotIndex: y * this.width + x,
          x,
          y,
          featureType,
          direction,
          elevation: resolvedElevation,
          reason: "readback-mismatch",
          observedFeatureType: readback.observedFeatureType,
          observedPlotIndex: readback.plotIndex,
          expectedFootprintReadback,
          expectedFootprintReadbackStatus:
            matchingFootprintCells === 0
              ? "empty-expected-footprint"
              : "partial-expected-footprint",
        };
      }
    }
    if (identity) checkNativeWonderCluster(this, plotIndex, identity, policy?.placementClass);
    return {
      status: "placed",
      plotIndex,
      x,
      y,
      featureType,
      direction,
      elevation: resolvedElevation,
    };
  }

  generateOfficialResources(
    width: number,
    height: number,
    minMarineResourceTypesOverride?: number
  ): number {
    const resolvedWidth = Math.max(0, Math.trunc(width));
    const resolvedHeight = Math.max(0, Math.trunc(height));
    const resolvedMinMarineResourceTypesOverride = Number.isFinite(minMarineResourceTypesOverride)
      ? Math.max(0, Math.trunc(minMarineResourceTypesOverride as number))
      : undefined;

    const resourceBuilder = (
      globalThis as typeof globalThis & {
        ResourceBuilder?: {
          setResourceType?: (x: number, y: number, resourceType: number) => void;
        };
      }
    ).ResourceBuilder;
    if (!resourceBuilder?.setResourceType) {
      throw new Error(
        "[Adapter] ResourceBuilder.setResourceType is unavailable for official resource generation."
      );
    }

    const officialResourceGenerator = (
      civ7ResourceGeneratorModule as unknown as {
        generateResources?: (
          width: number,
          height: number,
          minMarineResourceTypesOverride?: number
        ) => void;
      }
    ).generateResources;
    if (typeof officialResourceGenerator !== "function") {
      throw new Error("[Adapter] resource-generator.generateResources is unavailable.");
    }

    const noResource = this.NO_RESOURCE | 0;
    const resourcesBefore = this.countPlacedResources();
    let observedPlacedCount = 0;

    const originalSetResourceType = resourceBuilder.setResourceType.bind(resourceBuilder);
    resourceBuilder.setResourceType = (x: number, y: number, resourceType: number): void => {
      const previous = this.getResourceType(x, y) | 0;
      originalSetResourceType(x, y, resourceType);
      const next = this.getResourceType(x, y) | 0;
      if (previous === noResource && next !== noResource) observedPlacedCount += 1;
    };

    try {
      if (resolvedMinMarineResourceTypesOverride === undefined) {
        officialResourceGenerator(resolvedWidth, resolvedHeight);
      } else {
        officialResourceGenerator(
          resolvedWidth,
          resolvedHeight,
          resolvedMinMarineResourceTypesOverride
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `[Adapter] Official resource generation failed (width=${resolvedWidth}, height=${resolvedHeight}, minMarineResourceTypesOverride=${String(resolvedMinMarineResourceTypesOverride)}): ${message}`
      );
    } finally {
      resourceBuilder.setResourceType = originalSetResourceType;
    }

    const resourcesAfter = this.countPlacedResources();
    const countedPlaced = Math.max(0, resourcesAfter - resourcesBefore);
    const placedCount = Math.max(0, observedPlacedCount, countedPlaced);

    return placedCount;
  }

  generateOfficialDiscoveries(
    startPositions: ReadonlyArray<number>,
    polarMargin: number
  ): OfficialDiscoveryGenerationResult {
    const resolvedWidth = this.width;
    const resolvedHeight = this.height;
    const resolvedStartPositions = (Array.isArray(startPositions) ? startPositions : [])
      .filter((value) => Number.isFinite(value) && value >= 0)
      .map((value) => Math.trunc(value));
    const resolvedPolarMargin = Number.isFinite(polarMargin)
      ? Math.max(0, Math.trunc(polarMargin))
      : 0;

    const mapConstructibles = (
      globalThis as typeof globalThis & {
        MapConstructibles?: {
          addDiscovery?: (
            x: number,
            y: number,
            discoveryVisualType: number,
            discoveryActivationType: number
          ) => boolean;
        };
      }
    ).MapConstructibles;
    if (!mapConstructibles?.addDiscovery) {
      throw new Error(
        "[Adapter] MapConstructibles.addDiscovery is unavailable for official discovery generation."
      );
    }

    let attemptedCount = 0;
    let placedCount = 0;
    const originalAddDiscovery = mapConstructibles.addDiscovery;
    mapConstructibles.addDiscovery = (
      x: number,
      y: number,
      discoveryVisualType: number,
      discoveryActivationType: number
    ): boolean => {
      attemptedCount += 1;
      const placed = Boolean(
        originalAddDiscovery.call(
          mapConstructibles,
          x,
          y,
          discoveryVisualType,
          discoveryActivationType
        )
      );
      if (placed) placedCount += 1;
      return placed;
    };

    try {
      civ7GenerateDiscoveries(
        resolvedWidth,
        resolvedHeight,
        resolvedStartPositions,
        resolvedPolarMargin
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `[Adapter] Official discovery generation failed (width=${resolvedWidth}, height=${resolvedHeight}, startPositions=${resolvedStartPositions.length}, polarMargin=${resolvedPolarMargin}): ${message}`
      );
    } finally {
      mapConstructibles.addDiscovery = originalAddDiscovery;
    }

    return Object.freeze({ attemptedCount, placedCount });
  }

  generateSnow(width: number, height: number): void {
    civ7GenerateSnow(width, height);
  }

  assignStartPositions(
    playersLandmass1: number,
    playersLandmass2: number,
    westContinent: { west: number; east: number; south: number; north: number },
    eastContinent: { west: number; east: number; south: number; north: number },
    startSectorRows: number,
    startSectorCols: number,
    startSectors: boolean[]
  ): number[] {
    const result = civ7AssignStartPositions(
      playersLandmass1,
      playersLandmass2,
      westContinent,
      eastContinent,
      startSectorRows,
      startSectorCols,
      startSectors
    );
    return Array.isArray(result) ? result : [];
  }

  setStartPosition(plotIndex: number, playerId: number): void {
    const startPositioner = (
      globalThis as typeof globalThis & {
        StartPositioner?: { setStartPosition?: (plot: number, player: number) => void };
      }
    ).StartPositioner;
    if (startPositioner?.setStartPosition) {
      startPositioner.setStartPosition(plotIndex, playerId);
    }
  }

  getAliveMajorIds(): number[] {
    const players = (
      globalThis as typeof globalThis & {
        Players?: { getAliveMajorIds?: () => unknown };
      }
    ).Players;
    const result = players?.getAliveMajorIds?.();
    if (!Array.isArray(result)) return [];
    return result
      .filter((id): id is number => typeof id === "number" && Number.isInteger(id) && id >= 0)
      .map((id) => id | 0);
  }

  chooseStartSectors(
    players1: number,
    players2: number,
    rows: number,
    cols: number,
    humanNearEquator: boolean
  ): boolean[] {
    const result = civ7ChooseStartSectors(players1, players2, rows, cols, humanNearEquator);
    return Array.isArray(result) ? result : [];
  }

  needHumanNearEquator(): boolean {
    return civ7NeedHumanNearEquator();
  }

  assignAdvancedStartRegions(): void {
    civ7AssignAdvancedStartRegions();
  }

  addFloodplains(minLength: number, maxLength: number): void {
    // TerrainBuilder.addFloodplains may not exist in all engine versions
    const tb = TerrainBuilder as unknown as { addFloodplains?: (min: number, max: number) => void };
    if (typeof tb.addFloodplains === "function") {
      tb.addFloodplains(minLength, maxLength);
    }
  }

  recalculateFertility(): void {
    // FertilityBuilder may not exist in all engine versions
    const fb = (globalThis as unknown as { FertilityBuilder?: { recalculate?: () => void } })
      .FertilityBuilder;
    if (fb && typeof fb.recalculate === "function") {
      fb.recalculate();
    } else {
      console.log(
        "[Civ7Adapter] FertilityBuilder not available - fertility will be calculated by engine defaults"
      );
    }
  }
}

/**
 * Create a Civ7 adapter from current map dimensions
 */
export function createCiv7Adapter(
  plotEffectAliases?: Readonly<Record<string, string>>
): Civ7Adapter {
  const width = GameplayMap.getGridWidth();
  const height = GameplayMap.getGridHeight();
  return new Civ7Adapter(width, height, plotEffectAliases);
}
/** Minimal Civ7 runtime surface required to query roster-aware resource age policy. */
export type Civ7ResourceAgePolicyRuntime = Readonly<{
  Database?: Readonly<{
    makeHash?: (key: string) => number;
  }>;
  ResourceBuilder?: Readonly<{
    isResourceRequiredForAge?: (resourceTypeId: number, ageHash: number) => unknown;
  }>;
}>;

/**
 * Queries Civ7's roster-aware resource requirement policy without importing map-generation APIs.
 * `null` means the runtime surface is absent; engine failures and malformed answers remain errors.
 */
export function queryCiv7ResourceRequirementForAge(
  runtime: Civ7ResourceAgePolicyRuntime,
  resourceTypeId: number,
  ageType: OfficialAgeType
): boolean | null {
  const database = runtime.Database;
  const resourceBuilder = runtime.ResourceBuilder;
  if (
    typeof database?.makeHash !== "function" ||
    typeof resourceBuilder?.isResourceRequiredForAge !== "function"
  ) {
    return null;
  }

  const ageHash = database.makeHash(ageType);
  const result = resourceBuilder.isResourceRequiredForAge(resourceTypeId, ageHash);
  if (typeof result !== "boolean") {
    throw new TypeError(
      "[Adapter] ResourceBuilder.isResourceRequiredForAge returned a non-boolean result."
    );
  }
  return result;
}
