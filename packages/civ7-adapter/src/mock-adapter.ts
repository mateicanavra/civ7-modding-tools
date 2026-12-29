/** Configurable recording double. Product hosts use createHeadlessAdapter instead. */
import { NO_RIVER_TYPE, type OfficialAgeType } from "@civ7/map-policy";
import {
  DEFAULT_LANDMASS_IDS,
  DEFAULT_NO_RESOURCE,
  DEFAULT_PLOT_EFFECT_TYPES,
  DEFAULT_PLOT_TAGS,
  DEFAULT_TERRAIN_TYPE_INDICES,
  type PlotEffectType as MockPlotEffectType,
  SimulatedMap,
  snapshotAliveMajorPlayerIds,
} from "./simulated-map.js";
import type {
  EngineAdapter,
  LakeProjectionResult,
  LandmassIdName,
  MapInfo,
  MapInitParams,
  MapSizeId,
  NaturalWonderPlacementOutcome,
  OfficialDiscoveryGenerationResult,
  PlotTagName,
  RiverFinalizationArgs,
  RiverWriteIntent,
  VoronoiBoundingBox,
  VoronoiCell,
  VoronoiDiagram,
  VoronoiPoint2D,
  VoronoiSite,
  VoronoiUtils,
} from "./types.js";

export type { MockPlotEffectType };

type MockRandomFn = (max: number, label: string) => number;
const hashMockRngLabel = (label: string): number => {
  let hash = 5381;
  for (let i = 0; i < label.length; i++) {
    hash = ((hash << 5) + hash) ^ label.charCodeAt(i);
  }
  return hash | 0;
};

function createDeterministicMockRng(seed = 0): MockRandomFn {
  const baseSeed = seed | 0;
  const stateByLabel = new Map<string, number>();

  return (max, label) => {
    const bound = Math.max(1, max | 0);
    const key = label && label.length > 0 ? label : "rng";
    let state = stateByLabel.get(key);
    if (state == null) state = (baseSeed ^ hashMockRngLabel(key)) >>> 0;
    state = (state * 1664525 + 1013904223) >>> 0;
    stateByLabel.set(key, state);
    return state % bound;
  };
}

const DEFAULT_VORONOI_UTILS: VoronoiUtils = {
  createRandomSites(count: number, width: number, height: number): VoronoiSite[] {
    const sites: VoronoiSite[] = [];
    for (let id = 0; id < count; id++) {
      const seed1 = (id * 1664525 + 1013904223) >>> 0;
      const seed2 = (seed1 * 1664525 + 1013904223) >>> 0;
      const x = ((seed1 % 10000) / 10000) * width;
      const y = ((seed2 % 10000) / 10000) * height;
      sites.push({ x, y, voronoiId: id });
    }
    return sites;
  },

  computeVoronoi(
    sites: VoronoiSite[],
    _bbox: VoronoiBoundingBox,
    relaxationSteps = 0
  ): VoronoiDiagram {
    let currentSites = [...sites];

    for (let step = 0; step < relaxationSteps; step++) {
      currentSites = currentSites.map((site, i) => ({
        ...site,
        voronoiId: i,
      }));
    }

    const cells: VoronoiCell[] = currentSites.map((site) => ({
      site,
      halfedges: [],
    }));

    return { cells, edges: [], vertices: [] };
  },

  calculateCellArea(_cell: VoronoiCell): number {
    return 100;
  },

  normalize(v: VoronoiPoint2D): VoronoiPoint2D {
    const len = Math.sqrt(v.x * v.x + v.y * v.y);
    if (len < 1e-10) return { x: 0, y: 0 };
    return { x: v.x / len, y: v.y / len };
  },
};

export interface MockAdapterConfig {
  width?: number;
  height?: number;
  /** Map size selection id (Civ7: GameplayMap.getMapSize()) */
  mapSizeId?: MapSizeId;
  /** Map info row (Civ7: GameInfo.Maps.lookup(mapSizeId)) */
  mapInfo?: MapInfo | null;
  /** Exact ordered alive-major identities exposed by the simulated engine. */
  aliveMajorPlayerIds?: readonly number[];
  /**
   * Convenience count for tests whose behavior is independent of player identity.
   * Do not use this when exact setup or player ordering is part of the behavior under test.
   */
  aliveMajorCount?: number;
  /** Default terrain type for all tiles */
  defaultTerrainType?: number;
  /** Default elevation for all tiles */
  defaultElevation?: number;
  /** Default rainfall for all tiles */
  defaultRainfall?: number;
  /** Default temperature for all tiles */
  defaultTemperature?: number;
  /** Default biome type for all tiles */
  defaultBiomeType?: number;
  /** Custom engine-RNG implementation for tests that need exact call-level control. */
  rng?: MockRandomFn;
  /** Base seed for the adapter-owned deterministic engine-RNG simulation. */
  rngSeed?: number;
  /** Custom biome globals (default: DEFAULT_BIOME_GLOBALS) */
  biomeGlobals?: Record<string, number>;
  /** Custom feature type indices (default: DEFAULT_FEATURE_TYPES) */
  featureTypes?: Record<string, number>;
  /** Custom terrain type indices (default: DEFAULT_TERRAIN_TYPE_INDICES) */
  terrainTypeIndices?: Record<string, number>;
  /** Custom plot tag values (default: DEFAULT_PLOT_TAGS) */
  plotTags?: Partial<Record<PlotTagName, number>>;
  /** Custom landmass region values (default: DEFAULT_LANDMASS_IDS) */
  landmassIds?: Partial<Record<LandmassIdName, number>>;
  /** Optional feature validation hook for tests (return false to reject placement). */
  canHaveFeature?: (x: number, y: number, featureType: number) => boolean;
  /** Optional resource validation hook for tests (return false to reject placement). */
  canHaveResource?: (x: number, y: number, resourceType: number) => boolean;
  /**
   * Optional live-resource-policy hook. Omit it when the mock should report
   * that `isResourceRequiredForAge` is unavailable.
   */
  isResourceRequiredForAge?: (resourceTypeId: number, ageType: OfficialAgeType) => boolean | null;
  /** Sentinel used to represent "no resource". */
  noResourceSentinel?: number;
  /** Plot effect types and tag sets for getPlotEffectTypesContainingTags. */
  plotEffectTypes?: readonly MockPlotEffectType[];
  /**
   * Simulated successful placements returned by generateOfficialDiscoveries().
   * Defaults to 0.
   */
  officialDiscoveriesPlacedCount?: number;
  /**
   * Simulated successful placements returned by generateOfficialResources().
   * Defaults to 0.
   */
  officialResourcesPlacedCount?: number;
}

/**
 * Mock adapter for testing map generation logic without Civ7 engine
 */
export class MockAdapter extends SimulatedMap implements EngineAdapter {
  protected readonly source = "mock";
  private temperature: Uint8Array;
  private aliveMajorPlayerIds: readonly number[] | null;
  private canHaveFeatureFn?: (x: number, y: number, featureType: number) => boolean;
  private canHaveResourceFn?: (x: number, y: number, resourceType: number) => boolean;
  private isResourceRequiredForAgeFn?: (
    resourceTypeId: number,
    ageType: OfficialAgeType
  ) => boolean | null;
  private officialDiscoveriesPlacedCount: number;
  private officialResourcesPlacedCount: number;

  /** Track calls for testing */
  readonly calls: {
    emitRuntimeWarning: string[];
    setMapInitData: Array<MapInitParams>;
    setElevation: number[][];
    generateCliffsFromElevation: number;
    setRiverInfo: RiverWriteIntent[];
    finalizeRivers: RiverFinalizationArgs[];
    designateBiomes: Array<{ width: number; height: number }>;
    addFeatures: Array<{ width: number; height: number }>;
    stampNaturalWonder: Array<{
      x: number;
      y: number;
      featureType: number;
      direction: number;
      elevation: number;
    }>;
    generateOfficialDiscoveries: Array<{
      width: number;
      height: number;
      startPositions: number[];
      polarMargin: number;
    }>;
    generateOfficialResources: Array<{
      width: number;
      height: number;
      minMarineResourceTypesOverride?: number;
    }>;
    generateSnow: Array<{ width: number; height: number }>;
    setResourceType: Array<{ x: number; y: number; resourceType: number }>;
    generateLakes: Array<{ width: number; height: number; tilesPerLake: number }>;
    stampLakes: Array<{ width: number; height: number; lakeMask: Uint8Array }>;
    expandCoasts: Array<{ width: number; height: number }>;
    assignStartPositions: Array<{
      playersLandmass1: number;
      playersLandmass2: number;
      startSectorRows: number;
      startSectorCols: number;
    }>;
    setStartPosition: Array<{ plotIndex: number; playerId: number }>;
    assignAdvancedStartRegions: number;
    addFloodplains: Array<{ minLength: number; maxLength: number }>;
    recalculateFertility: number;
    addPlotEffect: Array<{ x: number; y: number; plotEffectType: number }>;
  };
  resourcesPlaced = 0;

  constructor(config: MockAdapterConfig = {}) {
    super(
      config.width ?? 128,
      config.height ?? 80,
      config.rng ?? createDeterministicMockRng(config.rngSeed)
    );
    this.mapSizeId = config.mapSizeId ?? 0;
    this.mapInfo = config.mapInfo ?? null;
    if (config.aliveMajorPlayerIds !== undefined && config.aliveMajorCount !== undefined) {
      throw new TypeError("MockAdapter accepts aliveMajorPlayerIds or aliveMajorCount, not both.");
    }
    this.aliveMajorPlayerIds =
      config.aliveMajorPlayerIds === undefined
        ? null
        : snapshotAliveMajorPlayerIds(config.aliveMajorPlayerIds);
    if (this.aliveMajorPlayerIds === null && config.aliveMajorCount !== undefined) {
      if (
        !Number.isSafeInteger(config.aliveMajorCount) ||
        config.aliveMajorCount < 0 ||
        config.aliveMajorCount > 64
      ) {
        throw new TypeError("MockAdapter aliveMajorCount must be an integer between 0 and 64.");
      }
      const count = config.aliveMajorCount;
      this.aliveMajorPlayerIds = Object.freeze(
        Array.from({ length: count }, (_, playerId) => playerId)
      );
    }
    this.noResourceSentinel = Number.isFinite(config.noResourceSentinel)
      ? (config.noResourceSentinel as number) | 0
      : DEFAULT_NO_RESOURCE;
    this.terrainTypes.fill(config.defaultTerrainType ?? 0);
    this.elevations.fill(config.defaultElevation ?? 100);
    this.rainfall.fill(config.defaultRainfall ?? 50);
    this.temperature = new Uint8Array(this.width * this.height).fill(
      config.defaultTemperature ?? 15
    );
    this.resources.fill(this.NO_RESOURCE);
    this.biomes.fill(config.defaultBiomeType ?? 0);
    if (config.biomeGlobals) this.biomeGlobals = config.biomeGlobals;
    if (config.featureTypes) this.featureTypes = config.featureTypes;
    this.terrainTypeIndices = config.terrainTypeIndices ?? { ...DEFAULT_TERRAIN_TYPE_INDICES };
    this.plotTags = { ...DEFAULT_PLOT_TAGS, ...(config.plotTags ?? {}) };
    this.landmassIds = { ...DEFAULT_LANDMASS_IDS, ...(config.landmassIds ?? {}) };
    this.canHaveFeatureFn = config.canHaveFeature;
    this.canHaveResourceFn = config.canHaveResource;
    this.isResourceRequiredForAgeFn = config.isResourceRequiredForAge;
    this.plotEffectTypes = (config.plotEffectTypes ?? DEFAULT_PLOT_EFFECT_TYPES).map((entry) => ({
      id: entry.id,
      name: entry.name,
      tags: new Set(entry.tags.map((tag) => tag.toUpperCase())),
    }));
    this.plotEffectsByIndex = new Map();
    this.officialDiscoveriesPlacedCount = Number.isFinite(config.officialDiscoveriesPlacedCount)
      ? Math.max(0, Math.trunc(config.officialDiscoveriesPlacedCount as number))
      : 0;
    this.officialResourcesPlacedCount = Number.isFinite(config.officialResourcesPlacedCount)
      ? Math.max(0, Math.trunc(config.officialResourcesPlacedCount as number))
      : 0;

    this.coastTerrainId = this.getTerrainTypeIndex("TERRAIN_COAST");
    this.oceanTerrainId = this.getTerrainTypeIndex("TERRAIN_OCEAN");
    this.mountainTerrainId = this.getTerrainTypeIndex("TERRAIN_MOUNTAIN");
    this.calls = {
      setElevation: [],
      generateCliffsFromElevation: 0,
      setRiverInfo: [],
      finalizeRivers: [],
      emitRuntimeWarning: [],
      setMapInitData: [],
      designateBiomes: [],
      addFeatures: [],
      stampNaturalWonder: [],
      generateOfficialDiscoveries: [],
      generateOfficialResources: [],
      generateSnow: [],
      setResourceType: [],
      generateLakes: [],
      stampLakes: [],
      expandCoasts: [],
      assignStartPositions: [],
      setStartPosition: [],
      assignAdvancedStartRegions: 0,
      addFloodplains: [],
      recalculateFertility: 0,
      addPlotEffect: [],
    };
  }

  /** Records human-facing warnings without coupling tests to a process console. */
  emitRuntimeWarning(message: string): void {
    this.calls.emitRuntimeWarning.push(message);
  }

  getTemperature(x: number, y: number): number {
    return this.temperature[this.idx(x, y)];
  }

  setMapInitData(params: MapInitParams): void {
    this.calls.setMapInitData.push({ ...params });
  }

  addPlotTag(_x: number, _y: number, _plotTag: number): void {
    // No-op in mock - plot tags are engine-specific
  }

  setPlotTag(_x: number, _y: number, _plotTag: number): void {
    // No-op in mock - plot tags are engine-specific
  }

  override canHaveFeature(_x: number, _y: number, _featureType: number): boolean {
    if (this.canHaveFeatureFn) {
      return this.canHaveFeatureFn(_x, _y, _featureType);
    }
    return this.canHaveFeatureByStaticPolicy(_x, _y, _featureType);
  }

  override setResourceType(x: number, y: number, resourceType: number): void {
    const i = this.idx(x, y);
    const prev = this.resources[i] ?? this.NO_RESOURCE;
    super.setResourceType(x, y, resourceType);
    this.calls.setResourceType.push({ x, y, resourceType });
    const hadResource = prev !== this.NO_RESOURCE;
    const hasResource = resourceType !== this.NO_RESOURCE;
    if (!hadResource && hasResource) this.resourcesPlaced += 1;
    if (hadResource && !hasResource) this.resourcesPlaced = Math.max(0, this.resourcesPlaced - 1);
  }

  override canHaveResource(x: number, y: number, resourceType: number): boolean {
    if ((resourceType | 0) === (this.NO_RESOURCE | 0)) return false;
    if (this.canHaveResourceFn) {
      return this.canHaveResourceFn(x, y, resourceType);
    }
    return this.canHaveResourceByStaticPolicy(x, y, resourceType);
  }

  /** Return the configured live-policy answer, or `null` when no hook is installed. */
  isResourceRequiredForAge(resourceTypeId: number, ageType: OfficialAgeType): boolean | null {
    return this.isResourceRequiredForAgeFn?.(resourceTypeId, ageType) ?? null;
  }

  getVoronoiUtils(): VoronoiUtils {
    return DEFAULT_VORONOI_UTILS;
  }

  createFractal(
    _fractalId: number,
    _width: number,
    _height: number,
    _grain: number,
    _flags: number
  ): void {
    // No-op in mock
  }

  getFractalHeight(_fractalId: number, _x: number, _y: number): number {
    return 0; // Mock: flat fractal
  }

  stampContinents(): void {
    // No-op in mock
  }

  override setElevation(values: readonly number[]): void {
    super.setElevation(values);
    this.calls.setElevation.push(Array.from(this.elevations));
  }

  override addPlotEffect(x: number, y: number, plotEffectType: number): void {
    super.addPlotEffect(x, y, plotEffectType);
    this.calls.addPlotEffect.push({ x, y, plotEffectType });
  }

  override setRiverInfo(intent: RiverWriteIntent): void {
    super.setRiverInfo(intent);
    this.calls.setRiverInfo.push(this.riverWriteIntents.get(this.idx(intent.x, intent.y))!);
  }

  override finalizeRivers(args: RiverFinalizationArgs): void {
    super.finalizeRivers(args);
    this.calls.finalizeRivers.push(Object.freeze([args[0], args[1], args[2], args[3]] as const));
  }

  override stampLakes(width: number, height: number, lakeMask: Uint8Array): LakeProjectionResult {
    this.calls.stampLakes.push({ width, height, lakeMask });
    return super.stampLakes(width, height, lakeMask);
  }

  override expandCoasts(width: number, height: number): void {
    this.calls.expandCoasts.push({ width, height });
    super.expandCoasts(width, height);
  }

  override placeNaturalWonder(
    x: number,
    y: number,
    featureType: number,
    direction: number,
    elevation?: number
  ): NaturalWonderPlacementOutcome {
    const outcome = super.placeNaturalWonder(x, y, featureType, direction, elevation);
    if (outcome.status === "placed" || outcome.reason === "readback-mismatch") {
      this.calls.stampNaturalWonder.push({
        x,
        y,
        featureType,
        direction,
        elevation: outcome.elevation,
      });
    }
    return outcome;
  }

  generateCliffsFromElevation(): void {
    // Record dispatch only: native cliff and terrain effects are not modeled.
    this.calls.generateCliffsFromElevation++;
  }

  generateLakes(width: number, height: number, tilesPerLake: number): void {
    this.calls.generateLakes.push({ width, height, tilesPerLake });
    // Mock: no-op
  }

  designateBiomes(width: number, height: number): void {
    // Track call for testing
    this.calls.designateBiomes.push({ width, height });
    // Mock: no-op (biomes already initialized to default)
  }

  addFeatures(width: number, height: number): void {
    // Track call for testing
    this.calls.addFeatures.push({ width, height });
    // Mock: no-op (features already initialized to NO_FEATURE)
  }

  generateOfficialDiscoveries(
    startPositions: ReadonlyArray<number>,
    polarMargin: number
  ): OfficialDiscoveryGenerationResult {
    const width = this.width;
    const height = this.height;
    const resolvedStartPositions = (Array.isArray(startPositions) ? startPositions : [])
      .filter((value) => Number.isFinite(value) && value >= 0)
      .map((value) => Math.trunc(value));
    const resolvedPolarMargin = Number.isFinite(polarMargin)
      ? Math.max(0, Math.trunc(polarMargin))
      : 0;

    this.calls.generateOfficialDiscoveries.push({
      width,
      height,
      startPositions: resolvedStartPositions,
      polarMargin: resolvedPolarMargin,
    });
    // The mock does not run the real generator; it reports the configured count
    // as both attempted and placed (no engine-side rejection in the mock).
    return Object.freeze({
      attemptedCount: this.officialDiscoveriesPlacedCount,
      placedCount: this.officialDiscoveriesPlacedCount,
    });
  }

  generateOfficialResources(
    width: number,
    height: number,
    minMarineResourceTypesOverride?: number
  ): number {
    const resolvedMinMarineResourceTypesOverride = Number.isFinite(minMarineResourceTypesOverride)
      ? Math.max(0, Math.trunc(minMarineResourceTypesOverride as number))
      : undefined;
    this.calls.generateOfficialResources.push({
      width,
      height,
      minMarineResourceTypesOverride: resolvedMinMarineResourceTypesOverride,
    });
    const placedCount = this.officialResourcesPlacedCount;
    this.resourcesPlaced += placedCount;
    return placedCount;
  }

  generateSnow(width: number, height: number): void {
    this.calls.generateSnow.push({ width, height });
    // Mock: no-op
  }

  assignStartPositions(
    playersLandmass1: number,
    playersLandmass2: number,
    _westContinent: { west: number; east: number; south: number; north: number },
    _eastContinent: { west: number; east: number; south: number; north: number },
    startSectorRows: number,
    startSectorCols: number,
    _startSectors: boolean[]
  ): number[] {
    this.calls.assignStartPositions.push({
      playersLandmass1,
      playersLandmass2,
      startSectorRows,
      startSectorCols,
    });
    // Mock: return array of placeholder positions (one per player)
    const totalPlayers = playersLandmass1 + playersLandmass2;
    return Array.from({ length: totalPlayers }, (_, i) => i * 100);
  }

  setStartPosition(plotIndex: number, playerId: number): void {
    this.calls.setStartPosition.push({ plotIndex, playerId });
  }

  getAliveMajorIds(): number[] {
    if (this.aliveMajorPlayerIds !== null) return [...this.aliveMajorPlayerIds];
    const count =
      Math.max(0, (this.mapInfo?.PlayersLandmass1 ?? 0) | 0) +
      Math.max(0, (this.mapInfo?.PlayersLandmass2 ?? 0) | 0);
    return Array.from({ length: count }, (_, playerId) => playerId);
  }

  assignAdvancedStartRegions(): void {
    this.calls.assignAdvancedStartRegions++;
    // Mock: no-op
  }

  addFloodplains(minLength: number, maxLength: number): void {
    this.calls.addFloodplains.push({ minLength, maxLength });
    // Mock: no-op
  }

  recalculateFertility(): void {
    this.calls.recalculateFertility++;
    // Mock: no-op
  }

  chooseStartSectors(
    _players1: number,
    _players2: number,
    _rows: number,
    _cols: number,
    _humanNearEquator: boolean
  ): boolean[] {
    // Mock: empty; callers can supply custom behavior if they need it.
    return [];
  }

  needHumanNearEquator(): boolean {
    return false;
  }

  // === MOCK-SPECIFIC HELPERS ===

  /** Set water mask for testing */
  setWater(x: number, y: number, isWater: boolean): void {
    this.areaIds = undefined;
    const index = this.idx(x, y);
    this.waterMask[index] = isWater ? 1 : 0;
    if (!isWater) {
      this.lakeMask[index] = 0;
    }
  }

  /** Set mountain mask for testing */
  setMountain(x: number, y: number, isMountain: boolean): void {
    this.mountainMask[this.idx(x, y)] = isMountain ? 1 : 0;
  }

  /** Fill all tiles with water/land */
  fillWater(isWater: boolean): void {
    this.areaIds = undefined;
    this.waterMask.fill(isWater ? 1 : 0);
    if (!isWater) {
      this.lakeMask.fill(0);
    }
  }

  /** Reset all data to defaults */
  reset(config: MockAdapterConfig = {}): void {
    this.areaIds = undefined;
    if (Number.isFinite(config.noResourceSentinel)) {
      this.noResourceSentinel = (config.noResourceSentinel as number) | 0;
    }
    this.terrainTypes.fill(config.defaultTerrainType ?? 0);
    this.elevations.fill(config.defaultElevation ?? 100);
    this.rainfall.fill(config.defaultRainfall ?? 50);
    this.temperature.fill(config.defaultTemperature ?? 15);
    this.features.fill(-1);
    this.resources.fill(this.NO_RESOURCE);
    this.biomes.fill(config.defaultBiomeType ?? 0);
    this.waterMask.fill(0);
    this.lakeMask.fill(0);
    this.validationMaterializedCoastMask.fill(0);
    this.mountainMask.fill(0);
    this.riverMask.fill(0);
    this.riverTypes.fill(NO_RIVER_TYPE);
    this.landmassRegionIds.fill(0);
    this.riverWriteIntents.clear();
    this.mapSizeId = config.mapSizeId ?? 0;
    this.mapInfo = config.mapInfo ?? null;
    this.calls.emitRuntimeWarning.length = 0;
    this.calls.setMapInitData.length = 0;
    this.calls.setElevation.length = 0;
    this.calls.generateCliffsFromElevation = 0;
    this.calls.setRiverInfo.length = 0;
    this.calls.finalizeRivers.length = 0;
    this.calls.designateBiomes.length = 0;
    this.calls.addFeatures.length = 0;
    this.calls.stampNaturalWonder.length = 0;
    this.calls.generateOfficialDiscoveries.length = 0;
    this.calls.generateOfficialResources.length = 0;
    this.calls.generateSnow.length = 0;
    this.calls.setResourceType.length = 0;
    this.calls.generateLakes.length = 0;
    this.calls.stampLakes.length = 0;
    this.calls.expandCoasts.length = 0;
    this.calls.assignStartPositions.length = 0;
    this.calls.setStartPosition.length = 0;
    this.calls.assignAdvancedStartRegions = 0;
    this.calls.addFloodplains.length = 0;
    this.calls.recalculateFertility = 0;
    this.calls.addPlotEffect.length = 0;
    this.resourcesPlaced = 0;
    this.terrainTypeIndices = config.terrainTypeIndices ?? { ...DEFAULT_TERRAIN_TYPE_INDICES };
    this.plotTags = { ...DEFAULT_PLOT_TAGS, ...(config.plotTags ?? {}) };
    this.landmassIds = { ...DEFAULT_LANDMASS_IDS, ...(config.landmassIds ?? {}) };
    this.canHaveFeatureFn = config.canHaveFeature ?? this.canHaveFeatureFn;
    this.canHaveResourceFn = config.canHaveResource ?? this.canHaveResourceFn;
    this.isResourceRequiredForAgeFn =
      config.isResourceRequiredForAge ?? this.isResourceRequiredForAgeFn;
    this.plotEffectTypes = (config.plotEffectTypes ?? DEFAULT_PLOT_EFFECT_TYPES).map((entry) => ({
      id: entry.id,
      name: entry.name,
      tags: new Set(entry.tags.map((tag) => tag.toUpperCase())),
    }));
    this.officialDiscoveriesPlacedCount = Number.isFinite(config.officialDiscoveriesPlacedCount)
      ? Math.max(0, Math.trunc(config.officialDiscoveriesPlacedCount as number))
      : this.officialDiscoveriesPlacedCount;
    this.officialResourcesPlacedCount = Number.isFinite(config.officialResourcesPlacedCount)
      ? Math.max(0, Math.trunc(config.officialResourcesPlacedCount as number))
      : this.officialResourcesPlacedCount;
    this.plotEffectsByIndex.clear();

    this.coastTerrainId = this.getTerrainTypeIndex("TERRAIN_COAST");
    this.oceanTerrainId = this.getTerrainTypeIndex("TERRAIN_OCEAN");
    this.mountainTerrainId = this.getTerrainTypeIndex("TERRAIN_MOUNTAIN");
  }

  /** Set biome type for testing */
  setBiome(x: number, y: number, biomeId: number): void {
    this.biomes[this.idx(x, y)] = biomeId;
  }

  /** Fill all tiles with a biome type */
  fillBiome(biomeId: number): void {
    this.biomes.fill(biomeId);
  }

  /** Register a custom biome global */
  registerBiomeGlobal(name: string, index: number): void {
    this.biomeGlobals[name] = index;
  }

  /** Register a custom feature type */
  registerFeatureType(name: string, index: number): void {
    this.featureTypes[name] = index;
  }
}

/**
 * Create a mock adapter with default configuration
 */
export function createMockAdapter(config?: MockAdapterConfig): MockAdapter {
  return new MockAdapter(config);
}
