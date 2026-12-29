/** Shared map storage and deterministic offline projections, without a host or a recorder. */
import {
  NO_RESOURCE as ADAPTER_NO_RESOURCE,
  CIV7_BROWSER_TABLES_V0,
  CIV7_STANDARD_ROW_LATITUDE_ENDPOINTS,
  getNaturalWonderFootprintIndices,
  hasUnsupportedNaturalWonderPolicyTags,
  isResourceAdjacentToLandRuntimeOptional,
  NO_RIVER_TYPE,
  RIVER_TYPE_MINOR,
  RIVER_TYPE_NAVIGABLE,
} from "@civ7/map-policy";
import {
  captureCurrentMapElevationSnapshot,
  captureCurrentMapLayer,
  captureCurrentRiverSurface,
  copyElevationIntent,
  deriveRiverProjectionFromCurrentSurface,
} from "./current-map-surface.js";
import { getCiv7RowLatitude } from "./map-metadata.js";
import type {
  CurrentMapElevationSnapshot,
  CurrentRiverSurface,
  FeatureData,
  LakeProjectionResult,
  LandmassIdName,
  MapInfo,
  MapSizeId,
  NaturalWonderPlacementOutcome,
  PlotTagName,
  ResourceCatalogEntry,
  ResourcePlacementIntent,
  ResourcePlacementOutcome,
  RiverCapabilities,
  RiverDirection,
  RiverFinalizationArgs,
  RiverProjectionResult,
  RiverWriteIntent,
} from "./types.js";

const RIVER_DIRECTIONS: Readonly<Record<RiverDirection, true>> = {
  EAST: true,
  NORTHEAST: true,
  NORTHWEST: true,
  WEST: true,
  SOUTHWEST: true,
  SOUTHEAST: true,
};
const MAX_RIVER_INTEGER = 0x7fffffff;
type ResourceValidPlacementRow = readonly [
  biomeType: number,
  terrainType: number,
  featureType: number,
];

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

const FEATURE_VALID_TERRAIN_TYPE_INDICES =
  CIV7_BROWSER_TABLES_V0.featureValidTerrainTypeIndices as Record<
    string,
    readonly number[] | undefined
  >;

const FEATURE_VALID_BIOME_TYPE_INDICES =
  CIV7_BROWSER_TABLES_V0.featureValidBiomeTypeIndices as Record<
    string,
    readonly number[] | undefined
  >;

const FEATURE_POLICIES = CIV7_BROWSER_TABLES_V0.featurePolicies as Record<
  string,
  FeaturePolicy | undefined
>;

const FEATURE_TAGS_BY_FEATURE_TYPE = CIV7_BROWSER_TABLES_V0.featureTagsByFeatureType as Record<
  string,
  readonly string[] | undefined
>;

const RESOURCE_VALID_PLACEMENT_ROWS = CIV7_BROWSER_TABLES_V0.resourceValidPlacementRows as Record<
  string,
  readonly ResourceValidPlacementRow[] | undefined
>;

const RESOURCE_PLACEMENT_FLAGS = CIV7_BROWSER_TABLES_V0.resourcePlacementFlags as Record<
  string,
  { adjacentToLand: boolean; lakeEligible: boolean } | undefined
>;

const DEFAULT_BIOME_GLOBALS: Record<string, number> = {
  ...CIV7_BROWSER_TABLES_V0.biomeGlobals,
};

const DEFAULT_FEATURE_TYPES: Record<string, number> = {
  ...CIV7_BROWSER_TABLES_V0.featureTypes,
};

/** Start offline terrain lookup from the generated browser tables. */
export const DEFAULT_TERRAIN_TYPE_INDICES: Record<string, number> = {
  ...CIV7_BROWSER_TABLES_V0.terrainTypeIndices,
};

/** Plot tags used by simulated maps unless a recording test supplies a different mapping. */
export const DEFAULT_PLOT_TAGS: Record<PlotTagName, number> = {
  NONE: 0,
  LANDMASS: 1,
  WATER: 2,
  EAST_LANDMASS: 3,
  WEST_LANDMASS: 4,
  EAST_WATER: 5,
  WEST_WATER: 6,
  ISLAND: 7,
};

/** Offline continent identifiers, including the sentinel for any landmass. */
export const DEFAULT_LANDMASS_IDS: Record<LandmassIdName, number> = {
  NONE: 0,
  WEST: 2,
  EAST: 1,
  DEFAULT: 0,
  ANY: -1,
};

export interface PlotEffectType {
  /** Local identifier returned to recipe projection code. */
  readonly id: number;
  /** Civ7 plot-effect key resolved by `getPlotEffectTypeIndex`. */
  readonly name: string;
  /** Search terms used by tag-based plot-effect queries against the local catalog. */
  readonly tags: readonly string[];
}

/** Built-in Civ7 plot effects available for local simulation. */
export const DEFAULT_PLOT_EFFECT_TYPES: readonly PlotEffectType[] = Object.freeze([
  Object.freeze({
    id: 0,
    name: "PLOTEFFECT_SNOW_LIGHT_PERMANENT",
    tags: Object.freeze(["SNOW", "LIGHT", "PERMANENT"]),
  }),
  Object.freeze({
    id: 1,
    name: "PLOTEFFECT_SNOW_MEDIUM_PERMANENT",
    tags: Object.freeze(["SNOW", "MEDIUM", "PERMANENT"]),
  }),
  Object.freeze({
    id: 2,
    name: "PLOTEFFECT_SNOW_HEAVY_PERMANENT",
    tags: Object.freeze(["SNOW", "HEAVY", "PERMANENT"]),
  }),
  Object.freeze({ id: 3, name: "PLOTEFFECT_SAND", tags: Object.freeze(["SAND"]) }),
  Object.freeze({ id: 4, name: "PLOTEFFECT_BURNED", tags: Object.freeze(["BURNED"]) }),
]);
/** Use the same empty resource sentinel for offline execution and test recordings. */
export const DEFAULT_NO_RESOURCE = ADAPTER_NO_RESOURCE;
const STANDARD_OCEAN_WATER_COLUMNS = 4;

// Engine odd-R (row-offset) hex neighbors, parity keyed on the ROW (`y & 1`).
// Even rows take the WEST diagonals, odd rows the EAST diagonals.
// X wraps and Y is bounded. The adapter cannot depend on MapGen Core's grid.
const ODD_R_NEIGHBORS_EVEN_ROW: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [-1, 1],
];

const ODD_R_NEIGHBORS_ODD_ROW: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 1],
];

function wrapX(x: number, width: number): number {
  return ((x % width) + width) % width;
}

function isWithinStandardCoastExpansionBand(x: number, width: number): boolean {
  const halfOceanColumns = STANDARD_OCEAN_WATER_COLUMNS / 2;
  return (
    x > halfOceanColumns &&
    (x < (width - STANDARD_OCEAN_WATER_COLUMNS) / 2 ||
      x > (width + STANDARD_OCEAN_WATER_COLUMNS) / 2) &&
    x < width - halfOceanColumns
  );
}

/** Capture ordered player identities without evaluating accessors or retaining caller-owned storage. */
export function snapshotAliveMajorPlayerIds(value: readonly number[]): readonly number[] {
  if (!Array.isArray(value)) {
    throw new TypeError("SimulatedMap aliveMajorPlayerIds must be an array.");
  }
  const ids: number[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const element = Object.getOwnPropertyDescriptor(value, String(index));
    if (!element) {
      throw new TypeError("SimulatedMap aliveMajorPlayerIds must not contain sparse entries.");
    }
    if (!("value" in element)) {
      throw new TypeError(
        "SimulatedMap aliveMajorPlayerIds must contain own data elements, not accessors."
      );
    }
    const playerId: unknown = element.value;
    if (
      typeof playerId !== "number" ||
      !Number.isInteger(playerId) ||
      playerId < 0 ||
      playerId > 63
    ) {
      throw new TypeError("SimulatedMap aliveMajorPlayerIds must contain Civ7 player ids 0..63.");
    }
    ids.push(playerId);
  }
  if (new Set(ids).size !== ids.length) {
    throw new TypeError("SimulatedMap aliveMajorPlayerIds must be unique.");
  }
  return Object.freeze(ids);
}
/** The host or test double supplies operations that have no portable calculation. */
export abstract class SimulatedMap {
  protected abstract readonly source: "headless" | "mock";
  readonly width: number;
  readonly height: number;

  protected mapSizeId: MapSizeId;
  protected mapInfo: MapInfo | null;
  protected terrainTypes: Int32Array;
  protected elevations: Float64Array;
  protected rainfall: Uint8Array;
  protected features: Int32Array;
  protected resources: Int16Array;
  protected biomes: Int32Array;
  protected waterMask: Uint8Array;
  protected lakeMask: Uint8Array;
  protected validationMaterializedCoastMask: Uint8Array;
  protected mountainMask: Uint8Array;
  protected landmassRegionIds: Uint8Array;
  protected riverMask: Uint8Array;
  protected riverTypes: Int32Array;
  protected riverWriteIntents = new Map<number, RiverWriteIntent>();
  private rngFn: (max: number, label: string) => number;
  protected biomeGlobals: Record<string, number>;
  protected featureTypes: Record<string, number>;
  protected terrainTypeIndices: Record<string, number>;
  protected plotTags: Record<PlotTagName, number>;
  protected landmassIds: Record<LandmassIdName, number>;
  protected noResourceSentinel: number;
  protected plotEffectTypes: Array<{ id: number; name: string; tags: Set<string> }>;
  protected plotEffectsByIndex: Map<number, Set<number>>;
  protected coastTerrainId: number;
  protected oceanTerrainId: number;
  protected mountainTerrainId: number;
  protected areaIds?: Int32Array;

  constructor(width: number, height: number, rng: (max: number, label: string) => number) {
    this.width = width;
    this.height = height;
    this.mapSizeId = 0;
    this.mapInfo = null;
    this.noResourceSentinel = DEFAULT_NO_RESOURCE;
    const size = this.width * this.height;

    this.terrainTypes = new Int32Array(size).fill(0);
    this.elevations = new Float64Array(size).fill(100);
    this.rainfall = new Uint8Array(size).fill(50);
    this.features = new Int32Array(size).fill(-1);
    this.resources = new Int16Array(size).fill(this.noResourceSentinel);
    this.biomes = new Int32Array(size).fill(0);
    this.waterMask = new Uint8Array(size);
    this.lakeMask = new Uint8Array(size);
    this.validationMaterializedCoastMask = new Uint8Array(size);
    this.mountainMask = new Uint8Array(size);
    this.riverMask = new Uint8Array(size);
    this.riverTypes = new Int32Array(size).fill(NO_RIVER_TYPE);
    this.landmassRegionIds = new Uint8Array(size);
    this.rngFn = rng;
    this.biomeGlobals = { ...DEFAULT_BIOME_GLOBALS };
    this.featureTypes = { ...DEFAULT_FEATURE_TYPES };
    this.terrainTypeIndices = { ...DEFAULT_TERRAIN_TYPE_INDICES };
    this.plotTags = { ...DEFAULT_PLOT_TAGS };
    this.landmassIds = { ...DEFAULT_LANDMASS_IDS };
    this.plotEffectTypes = DEFAULT_PLOT_EFFECT_TYPES.map((entry) => ({
      id: entry.id,
      name: entry.name,
      tags: new Set(entry.tags.map((tag) => tag.toUpperCase())),
    }));
    this.plotEffectsByIndex = new Map();
    this.coastTerrainId = this.getTerrainTypeIndex("TERRAIN_COAST");
    this.oceanTerrainId = this.getTerrainTypeIndex("TERRAIN_OCEAN");
    this.mountainTerrainId = this.getTerrainTypeIndex("TERRAIN_MOUNTAIN");
  }

  protected idx(x: number, y: number): number {
    return y * this.width + x;
  }

  // === MAP INIT / MAP INFO ===

  getMapSizeId(): MapSizeId {
    return this.mapSizeId;
  }

  lookupMapInfo(_mapSizeId: MapSizeId): MapInfo | null {
    return this.mapInfo;
  }

  // === TERRAIN READS ===

  isWater(x: number, y: number): boolean {
    const i = this.idx(x, y);
    if (this.waterMask[i] === 1) return true;
    const terrain = this.terrainTypes[i];
    return terrain === this.coastTerrainId || terrain === this.oceanTerrainId;
  }

  isLake(x: number, y: number): boolean {
    return this.lakeMask[this.idx(x, y)] === 1;
  }

  getAreaId(x: number, y: number): number {
    // A cold read must not issue an observable engine maintenance command.
    this.areaIds ??= this.computeAreaIds();
    return this.areaIds[this.idx(x, y)];
  }

  isMountain(x: number, y: number): boolean {
    const i = this.idx(x, y);
    if (this.mountainMask[i] === 1) return true;
    return this.terrainTypes[i] === this.mountainTerrainId;
  }

  isAdjacentToRivers(x: number, y: number, radius = 1): boolean {
    const r = Math.max(0, radius | 0);
    for (let dy = -r; dy <= r; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= this.height) continue;
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= this.width) continue;
        if (this.riverMask[this.idx(nx, ny)] === 1) return true;
      }
    }
    return false;
  }

  getRiverType(x: number, y: number): number {
    return this.riverTypes[this.idx(x, y)] ?? NO_RIVER_TYPE;
  }

  isRiver(x: number, y: number): boolean {
    return this.getRiverType(x, y) !== NO_RIVER_TYPE;
  }

  isNavigableRiver(x: number, y: number): boolean {
    return this.getRiverType(x, y) === RIVER_TYPE_NAVIGABLE;
  }

  getElevation(x: number, y: number): number {
    return this.elevations[this.idx(x, y)];
  }

  getTerrainType(x: number, y: number): number {
    return this.terrainTypes[this.idx(x, y)];
  }

  getTerrainTypeIndex(name: string): number {
    return this.terrainTypeIndices[name] ?? -1;
  }

  getRainfall(x: number, y: number): number {
    return this.rainfall[this.idx(x, y)];
  }

  getLatitude(_x: number, y: number): number {
    return getCiv7RowLatitude(CIV7_STANDARD_ROW_LATITUDE_ENDPOINTS, this.height, y);
  }

  // === TERRAIN WRITES ===

  setTerrainType(x: number, y: number, terrainType: number): void {
    this.areaIds = undefined;
    const index = this.idx(x, y);
    this.terrainTypes[index] = terrainType;
    this.waterMask[index] =
      terrainType === this.coastTerrainId || terrainType === this.oceanTerrainId ? 1 : 0;
    this.mountainMask[index] = terrainType === this.mountainTerrainId ? 1 : 0;
    this.validationMaterializedCoastMask[index] = 0;
    if (terrainType !== this.coastTerrainId) {
      this.lakeMask[index] = 0;
    }
  }

  setRainfall(x: number, y: number, value: number): void {
    this.rainfall[this.idx(x, y)] = Math.max(0, Math.min(200, value));
  }

  setLandmassRegionId(x: number, y: number, regionId: number): void {
    this.landmassRegionIds[this.idx(x, y)] = regionId;
  }

  setLandmassId(x: number, y: number, regionId: number): void {
    this.setLandmassRegionId(x, y, regionId);
  }

  getPlotTagId(name: PlotTagName): number {
    return this.plotTags[name] ?? -1;
  }

  getLandmassId(name: LandmassIdName): number {
    return this.landmassIds[name] ?? -1;
  }

  // === FEATURE READS/WRITES ===

  getFeatureType(x: number, y: number): number {
    return this.features[this.idx(x, y)];
  }

  setFeatureType(x: number, y: number, featureData: FeatureData): void {
    this.features[this.idx(x, y)] = featureData.Feature;
  }

  canHaveFeature(x: number, y: number, featureType: number): boolean {
    return this.canHaveFeatureByStaticPolicy(x, y, featureType);
  }

  canHaveFeatureParam(x: number, y: number, featureData: FeatureData): boolean {
    return this.canHaveFeature(x, y, featureData.Feature);
  }

  protected canHaveFeatureByStaticPolicy(x: number, y: number, featureType: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    const normalizedFeatureType = featureType | 0;
    if (normalizedFeatureType < 0) return false;
    if ((this.getFeatureType(x, y) | 0) !== this.NO_FEATURE) return false;

    const featureKey = String(normalizedFeatureType);
    const validTerrainTypes = FEATURE_VALID_TERRAIN_TYPE_INDICES[featureKey];
    if (validTerrainTypes?.length && !validTerrainTypes.includes(this.getTerrainType(x, y) | 0)) {
      return false;
    }

    const validBiomeTypes = FEATURE_VALID_BIOME_TYPE_INDICES[featureKey];
    if (validBiomeTypes?.length && !validBiomeTypes.includes(this.getBiomeType(x, y) | 0)) {
      return false;
    }

    const policy = FEATURE_POLICIES[featureKey];
    if (
      policy?.naturalWonderTiles !== undefined &&
      hasUnsupportedNaturalWonderPolicyTags(FEATURE_TAGS_BY_FEATURE_TYPE[featureKey])
    ) {
      return false;
    }
    if (
      policy?.minimumElevation !== undefined &&
      this.getElevation(x, y) < policy.minimumElevation
    ) {
      return false;
    }

    return true;
  }

  get NO_RESOURCE(): number {
    return this.noResourceSentinel;
  }

  getResourceType(x: number, y: number): number {
    return this.resources[this.idx(x, y)];
  }

  setResourceType(x: number, y: number, resourceType: number): void {
    this.resources[this.idx(x, y)] = resourceType;
  }

  canHaveResource(x: number, y: number, resourceType: number): boolean {
    if ((resourceType | 0) === (this.NO_RESOURCE | 0)) return false;
    return this.canHaveResourceByStaticPolicy(x, y, resourceType);
  }

  protected canHaveResourceByStaticPolicy(x: number, y: number, resourceType: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    const normalizedResourceType = resourceType | 0;
    const validRows = RESOURCE_VALID_PLACEMENT_ROWS[String(normalizedResourceType)];
    if (!validRows?.length) return false;

    const biomeType = this.getBiomeType(x, y) | 0;
    const terrainType = this.getTerrainType(x, y) | 0;
    const featureType = this.getFeatureType(x, y) | 0;
    let validSurface = false;
    for (const row of validRows) {
      if (row[0] !== biomeType || row[1] !== terrainType) continue;
      if (row[2] !== featureType) continue;
      validSurface = true;
      break;
    }
    if (!validSurface) return false;

    const flags = RESOURCE_PLACEMENT_FLAGS[String(normalizedResourceType)];
    if (
      flags?.adjacentToLand &&
      !isResourceAdjacentToLandRuntimeOptional(normalizedResourceType) &&
      !this.hasAdjacentLand(x, y)
    ) {
      return false;
    }

    return true;
  }

  private hasAdjacentLand(x: number, y: number): boolean {
    const offsets = (y & 1) === 1 ? ODD_R_NEIGHBORS_ODD_ROW : ODD_R_NEIGHBORS_EVEN_ROW;
    for (const [dx, dy] of offsets) {
      const ny = y + dy;
      if (ny < 0 || ny >= this.height) continue;
      const nx = this.width > 0 ? wrapX(x + dx, this.width) : x + dx;
      if (!this.isWater(nx, ny)) return true;
    }
    return false;
  }

  getResourceCatalog(): ResourceCatalogEntry[] {
    // Catalog IDs are static. Names and class data require live GameInfo.
    return Object.entries(CIV7_BROWSER_TABLES_V0.resourceTypes as Record<string, number>)
      .map(([resourceType, index]) => ({
        index: index | 0,
        resourceType,
        resourceClassType: null,
        name: null,
      }))
      .sort((a, b) => a.index - b.index);
  }

  placeResourceIntent(intent: ResourcePlacementIntent): ResourcePlacementOutcome {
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
    const required = new Set(tags.map((tag) => tag.toUpperCase()));
    return this.plotEffectTypes
      .filter((entry) => {
        for (const tag of required) {
          if (!entry.tags.has(tag)) return false;
        }
        return true;
      })
      .map((entry) => entry.id);
  }

  getPlotEffectTypeIndex(name: string): number {
    const target = name.toUpperCase().startsWith("PLOTEFFECT_")
      ? name.toUpperCase()
      : `PLOTEFFECT_${name.toUpperCase()}`;
    const match = this.plotEffectTypes.find((entry) => entry.name === target);
    return match ? match.id : -1;
  }

  addPlotEffect(x: number, y: number, plotEffectType: number): void {
    const index = this.idx(x, y);
    const existing = this.plotEffectsByIndex.get(index);
    if (existing) {
      existing.add(plotEffectType);
    } else {
      this.plotEffectsByIndex.set(index, new Set([plotEffectType]));
    }
  }

  hasPlotEffect(x: number, y: number, plotEffectType: number): boolean {
    const existing = this.plotEffectsByIndex.get(this.idx(x, y));
    return existing ? existing.has(plotEffectType) : false;
  }

  // === RANDOM NUMBER GENERATION ===

  getRandomNumber(max: number, label: string): number {
    return this.rngFn(max, label);
  }

  // === UTILITIES ===

  validateAndFixTerrain(): void {
    this.materializeValidationCoasts(this.width, this.height);
    this.storeWaterData();
  }

  recalculateAreas(): void {
    this.areaIds = this.computeAreaIds();
  }

  /** Dense row-major component IDs for local topology, not native Civ7 identifiers. */
  private computeAreaIds(): Int32Array {
    const { width, height } = this;
    const ids = new Int32Array(width * height).fill(-1);
    const queue = new Int32Array(ids.length);
    let id = 0;
    for (let start = 0; start < ids.length; start++) {
      if (ids[start] !== -1) continue;
      const water = this.isWater(start % width, Math.floor(start / width));
      ids[start] = id;
      queue[0] = start;
      let end = 1;
      for (let next = 0; next < end; next++) {
        const current = queue[next];
        const x = current % width;
        const y = Math.floor(current / width);
        const neighbors = (y & 1) === 1 ? ODD_R_NEIGHBORS_ODD_ROW : ODD_R_NEIGHBORS_EVEN_ROW;
        for (const [dx, dy] of neighbors) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          const nx = wrapX(x + dx, width);
          const index = this.idx(nx, ny);
          if (ids[index] !== -1 || this.isWater(nx, ny) !== water) continue;
          ids[index] = id;
          queue[end++] = index;
        }
      }
      id++;
    }
    return ids;
  }

  setElevation(values: readonly number[]): void {
    const snapshot = copyElevationIntent(values, this.width, this.height);
    this.elevations.set(snapshot);
  }

  readCurrentMapElevationSnapshot(): CurrentMapElevationSnapshot {
    return captureCurrentMapElevationSnapshot({
      source: this.source,
      width: this.width,
      height: this.height,
      read: (x, y) => this.getElevation(x, y),
    });
  }

  modelRivers(_minLength: number, _maxLength: number, _navigableTerrain: number): void {
    this.riverMask.fill(0);
    this.riverTypes.fill(NO_RIVER_TYPE);

    // Reflect only navigable terrain already stamped by the recipe.
    for (let i = 0; i < this.width * this.height; i++) {
      if ((this.terrainTypes[i] ?? 0) !== (_navigableTerrain | 0)) continue;
      this.riverMask[i] = 1;
      this.riverTypes[i] = RIVER_TYPE_NAVIGABLE;
    }
  }

  getRiverCapabilities(): RiverCapabilities {
    return {
      source: this.source,
      setRiverInfo: { status: "available" },
      finalizeRivers: { status: "available" },
      riverTypeReadback: { status: "available" },
    };
  }

  setRiverInfo(intent: RiverWriteIntent): void {
    if (!intent || typeof intent !== "object" || Array.isArray(intent))
      throw new TypeError("[SimulatedMap] River write intent must be an object.");
    const { x, y, direction, riverClass } = intent;
    if (
      ![this.width, this.height].every(
        (value) => Number.isInteger(value) && value > 0 && value <= MAX_RIVER_INTEGER
      )
    )
      throw new RangeError(
        "[SimulatedMap] River dimensions must be positive signed-32-bit integers."
      );
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= this.width ||
      y >= this.height
    )
      throw new RangeError("[SimulatedMap] River coordinates must be in-bounds integers.");
    if (
      typeof direction !== "string" ||
      !Object.prototype.hasOwnProperty.call(RIVER_DIRECTIONS, direction)
    )
      throw new TypeError("[SimulatedMap] River direction must be a geographic symbol.");
    if (riverClass !== "MINOR" && riverClass !== "NAVIGABLE")
      throw new TypeError("[SimulatedMap] River class must be MINOR or NAVIGABLE.");
    const snapshot = Object.freeze({ x, y, direction, riverClass });

    this.riverWriteIntents.set(this.idx(x, y), snapshot);
  }

  finalizeRivers(args: RiverFinalizationArgs): void {
    if (!Array.isArray(args) || args.length !== 4 || typeof args[0] !== "boolean")
      throw new TypeError(
        "[SimulatedMap] River finalization requires [boolean, percent, minLength, upstream]."
      );
    for (const [offset, value] of args.slice(1).entries()) {
      const max = offset === 0 ? 100 : MAX_RIVER_INTEGER;
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > max)
        throw new RangeError(
          `[SimulatedMap] River finalization argument ${offset + 1} must be an integer in [0, ${max}].`
        );
    }

    // Declared intent only: no drainage, slope, class demotion, or ocean-connectivity simulation.
    for (const [plotIndex, intent] of this.riverWriteIntents) {
      // Wet direction declarations do not turn water into dry river terrain.
      if (this.isWater(intent.x, intent.y)) continue;
      this.riverMask[plotIndex] = 1;
      this.riverTypes[plotIndex] =
        intent.riverClass === "MINOR" ? RIVER_TYPE_MINOR : RIVER_TYPE_NAVIGABLE;
      if (intent.riverClass === "NAVIGABLE")
        this.setTerrainType(
          intent.x,
          intent.y,
          this.getTerrainTypeIndex("TERRAIN_NAVIGABLE_RIVER")
        );
    }
  }

  storeWaterData(): void {
    this.areaIds = undefined;
    const size = this.width * this.height;
    for (let i = 0; i < size; i++) {
      const terrain = this.terrainTypes[i] ?? 0;
      this.waterMask[i] =
        terrain === this.coastTerrainId || terrain === this.oceanTerrainId ? 1 : 0;
      if (terrain !== this.coastTerrainId) {
        this.lakeMask[i] = 0;
      }
    }
  }

  /** Reads current terrain ids through the same overridable getter used by point reads. */
  readCurrentMapTerrainTypes(): Int32Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int32Array,
      (x, y) => this.getTerrainType(x, y) | 0
    );
  }

  /** Reads current elevations through the same overridable getter used by point reads. */
  readCurrentMapElevations(): Int16Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int16Array,
      (x, y) => this.getElevation(x, y) | 0
    );
  }

  /** Reads current biome ids through the same overridable getter used by point reads. */
  readCurrentMapBiomeTypes(): Int32Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int32Array,
      (x, y) => this.getBiomeType(x, y) | 0
    );
  }

  /** Reads current feature ids through the same overridable getter used by point reads. */
  readCurrentMapFeatureTypes(): Int32Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int32Array,
      (x, y) => this.getFeatureType(x, y) | 0
    );
  }

  /** Reads the current water classification through the overridable point-read boundary. */
  readCurrentMapWaterMask(): Uint8Array {
    return captureCurrentMapLayer(this.width, this.height, Uint8Array, (x, y) =>
      this.isWater(x, y) ? 1 : 0
    );
  }

  /** Reads the current lake classification through the overridable point-read boundary. */
  readCurrentMapLakeMask(): Uint8Array {
    return captureCurrentMapLayer(this.width, this.height, Uint8Array, (x, y) =>
      this.isLake(x, y) ? 1 : 0
    );
  }

  /** Reads current area ids through the same overridable getter used by point reads. */
  readCurrentMapAreaIds(): Int32Array {
    return captureCurrentMapLayer(
      this.width,
      this.height,
      Int32Array,
      (x, y) => this.getAreaId(x, y) | 0
    );
  }

  /**
   * Reads detached terrain and river classifications through the public getter semantics.
   * This preserves subclass behavior rather than exposing or copying protected backing arrays.
   */
  readCurrentRiverSurface(): CurrentRiverSurface {
    return captureCurrentRiverSurface({
      width: this.width,
      height: this.height,
      noRiverType: NO_RIVER_TYPE,
      minorRiverType: RIVER_TYPE_MINOR,
      navigableRiverType: RIVER_TYPE_NAVIGABLE,
      navigableRiverTerrainType: this.getTerrainTypeIndex("TERRAIN_NAVIGABLE_RIVER"),
      typeReadbackSupported: true,
      unsupportedReason:
        "Simulated river-type metadata readback reflects declared intent only, not native river behavior.",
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
        `[SimulatedMap] River projection dimensions ${width}x${height} do not match the current map ${this.width}x${this.height}.`
      );
    }
    return deriveRiverProjectionFromCurrentSurface(
      this.readCurrentRiverSurface(),
      plannedNavigableRiverMask,
      "SimulatedMap"
    );
  }

  /** Stamp the requested lakes and derive readback from the resulting local terrain. */
  stampLakes(width: number, height: number, lakeMask: Uint8Array): LakeProjectionResult {
    const expectedSize = Math.max(0, (width | 0) * (height | 0));
    if (lakeMask.length !== expectedSize) {
      throw new Error(
        `[SimulatedMap] Invalid lake mask length for stampLakes (expected ${expectedSize}, got ${lakeMask.length}).`
      );
    }

    let plannedLakeTileCount = 0;
    this.lakeMask.fill(0);
    this.areaIds = undefined;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (lakeMask[idx] !== 1) continue;
        plannedLakeTileCount += 1;
        this.terrainTypes[idx] = this.coastTerrainId;
        this.lakeMask[idx] = 1;
      }
    }

    this.recalculateAreas();
    this.storeWaterData();

    const stampedLakeMask = new Uint8Array(expectedSize);
    const rejectedLakeMask = new Uint8Array(expectedSize);
    const engineTerrain = new Int32Array(expectedSize);
    const engineWaterMask = new Uint8Array(expectedSize);
    const engineLakeMask = new Uint8Array(expectedSize);
    const engineAreaId = new Int32Array(expectedSize);
    const engineElevation = new Int16Array(expectedSize);
    const terrainMismatchMask = new Uint8Array(expectedSize);
    const nonWaterMask = new Uint8Array(expectedSize);
    const nonLakeMask = new Uint8Array(expectedSize);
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
        if (lakeMask[idx] !== 1) continue;
        if (terrain !== this.coastTerrainId) {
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
      plannedLakeMask: lakeMask,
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
    const resolvedWidth = Math.max(0, Math.min(this.width, width | 0));
    const resolvedHeight = Math.max(0, Math.min(this.height, height | 0));
    if (resolvedWidth <= 0 || resolvedHeight <= 0) return;

    const coastTerrain = this.coastTerrainId;
    for (let y = 0; y < resolvedHeight; y++) {
      for (let x = 0; x < resolvedWidth; x++) {
        if (!isWithinStandardCoastExpansionBand(x, resolvedWidth)) continue;
        const idx = this.idx(x, y);
        if ((this.terrainTypes[idx] | 0) !== this.oceanTerrainId) continue;
        const adjacentCoastRegionId = this.adjacentCoastRegionId(
          x,
          y,
          resolvedWidth,
          resolvedHeight
        );
        if (adjacentCoastRegionId === null) continue;
        if (this.rngFn(4, "Shallow Water Scatter") !== 0) continue;
        this.terrainTypes[idx] = coastTerrain;
        this.landmassRegionIds[idx] = adjacentCoastRegionId & 0xff;
      }
    }
  }

  private materializeValidationCoasts(width: number, height: number): void {
    const nextTerrain = new Int32Array(this.terrainTypes);
    const nextLandmassRegionIds = new Uint8Array(this.landmassRegionIds);
    const nextValidationMaterializedCoastMask = new Uint8Array(
      this.validationMaterializedCoastMask
    );
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = this.idx(x, y);
        if ((this.terrainTypes[idx] | 0) !== this.oceanTerrainId) continue;
        if (!this.hasAdjacentLandTerrain(x, y, width, height)) continue;
        const adjacentCoastRegionId = this.adjacentCoastRegionId(x, y, width, height, {
          includeValidationMaterializedCoast: false,
        });
        if (adjacentCoastRegionId === null) continue;
        nextTerrain[idx] = this.coastTerrainId;
        nextLandmassRegionIds[idx] = adjacentCoastRegionId & 0xff;
        nextValidationMaterializedCoastMask[idx] = 1;
      }
    }
    this.terrainTypes = nextTerrain;
    this.landmassRegionIds = nextLandmassRegionIds;
    this.validationMaterializedCoastMask = nextValidationMaterializedCoastMask;
  }

  private adjacentCoastRegionId(
    x: number,
    y: number,
    width: number,
    height: number,
    options: Readonly<{ includeValidationMaterializedCoast?: boolean }> = {}
  ): number | null {
    const neighbors = (y & 1) === 1 ? ODD_R_NEIGHBORS_ODD_ROW : ODD_R_NEIGHBORS_EVEN_ROW;
    for (const [dx, dy] of neighbors) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      const nx = wrapX(x + dx, width);
      const neighborIndex = this.idx(nx, ny);
      if ((this.terrainTypes[neighborIndex] | 0) === this.coastTerrainId) {
        if (
          options.includeValidationMaterializedCoast === false &&
          this.validationMaterializedCoastMask[neighborIndex] === 1
        ) {
          continue;
        }
        return this.landmassRegionIds[neighborIndex] | 0;
      }
    }
    return null;
  }

  private hasAdjacentLandTerrain(x: number, y: number, width: number, height: number): boolean {
    const neighbors = (y & 1) === 1 ? ODD_R_NEIGHBORS_ODD_ROW : ODD_R_NEIGHBORS_EVEN_ROW;
    for (const [dx, dy] of neighbors) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      const nx = wrapX(x + dx, width);
      const terrain = this.terrainTypes[this.idx(nx, ny)] | 0;
      if (terrain !== this.coastTerrainId && terrain !== this.oceanTerrainId) return true;
    }
    return false;
  }

  // === BIOMES ===

  getBiomeGlobal(name: string): number {
    const biomeType = name.toUpperCase().startsWith("BIOME_")
      ? name.toUpperCase()
      : `BIOME_${name.toUpperCase()}`;
    return this.biomeGlobals[biomeType] ?? -1;
  }

  setBiomeType(x: number, y: number, biomeId: number): void {
    this.biomes[this.idx(x, y)] = biomeId;
  }

  getBiomeType(x: number, y: number): number {
    return this.biomes[this.idx(x, y)];
  }

  // === FEATURES (extended) ===

  getFeatureTypeIndex(name: string): number {
    return this.featureTypes[name] ?? -1;
  }

  get NO_FEATURE(): number {
    return -1;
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
    elevation?: number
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
    const policy = FEATURE_POLICIES[String(featureType | 0)];
    const footprint = getNaturalWonderFootprintIndices({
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
        reason: "unsupported-footprint",
      };
    }
    for (const plotIndex of footprint) {
      const fy = (plotIndex / this.width) | 0;
      const fx = plotIndex - fy * this.width;
      if (!this.canHaveFeature(fx, fy, featureType)) {
        return {
          status: "rejected",
          plotIndex: y * this.width + x,
          x,
          y,
          featureType,
          direction,
          reason: "can-have-feature-param-false",
          observedFeatureType: this.getFeatureType(fx, fy),
          observedPlotIndex: plotIndex,
        };
      }
    }

    const i = this.idx(x, y);
    const resolvedElevation = Number.isFinite(elevation)
      ? (elevation as number)
      : this.elevations[i]!;
    for (const plotIndex of footprint) {
      const fy = (plotIndex / this.width) | 0;
      const fx = plotIndex - fy * this.width;
      this.setFeatureType(fx, fy, {
        Feature: featureType,
        Direction: direction,
        Elevation: resolvedElevation,
      });
    }
    const readFootprintCell = (plotIndex: number) => {
      const fy = Math.trunc(plotIndex / this.width);
      const fx = plotIndex - fy * this.width;
      return {
        plotIndex,
        observedFeatureType: this.getFeatureType(fx, fy) | 0,
      };
    };
    const [firstFootprintPlotIndex, ...remainingFootprintPlotIndices] = footprint;
    const expectedFootprintReadback: NaturalWonderReadbackMismatch["expectedFootprintReadback"] = [
      readFootprintCell(firstFootprintPlotIndex),
      ...remainingFootprintPlotIndices.map(readFootprintCell),
    ];
    for (const readback of expectedFootprintReadback) {
      if (readback.observedFeatureType !== (featureType | 0)) {
        const matchingFootprintCells = expectedFootprintReadback.filter(
          (cell) => cell.observedFeatureType === (featureType | 0)
        ).length;
        return {
          status: "rejected",
          plotIndex,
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
}
