import { SimulatedMap, snapshotAliveMajorPlayerIds } from "./simulated-map.js";
import type {
  EngineAdapter,
  EngineAdapterMethodKey,
  MapDimensions,
  MapInfo,
  MapSizeId,
} from "./types.js";

/** Hosts supply one fresh map-seeded RNG, distinct from the Core execution stream. */
export type HeadlessAdapterConfig = Readonly<{
  dimensions: Readonly<MapDimensions>;
  mapSizeId: MapSizeId;
  mapInfo: MapInfo | null;
  aliveMajorPlayerIds: readonly number[];
  rng: EngineAdapter["getRandomNumber"];
}>;

/** Requested operations without local behavior, in first-use order. All other results
 * are local computations or simulations, never verified game observations. */
export type HeadlessExecutionEvidence = Readonly<{
  source: "headless";
  unavailable: readonly EngineAdapterMethodKey[];
}>;

/** Evidence belongs to the host. Recipe steps retain only their declared EngineAdapter methods. */
export interface HeadlessAdapter extends EngineAdapter {
  readExecutionEvidence(): HeadlessExecutionEvidence;
}

class HeadlessMap extends SimulatedMap implements HeadlessAdapter {
  protected readonly source = "headless";
  private readonly unavailable = new Set<EngineAdapterMethodKey>();
  private readonly players: readonly number[];

  constructor(config: HeadlessAdapterConfig) {
    const { width, height } = config.dimensions;
    if (
      !Number.isSafeInteger(width) ||
      !Number.isSafeInteger(height) ||
      width <= 0 ||
      height <= 0 ||
      width * height > 0x7fffffff
    ) {
      throw new RangeError(
        "Headless map dimensions must define a positive signed-32-bit plot count."
      );
    }
    if (typeof config.rng !== "function") throw new TypeError("Headless map requires an RNG.");
    super(width, height, config.rng);
    this.mapSizeId = config.mapSizeId;
    this.mapInfo = config.mapInfo === null ? null : Object.freeze({ ...config.mapInfo });
    this.players = snapshotAliveMajorPlayerIds(config.aliveMajorPlayerIds);
  }

  readExecutionEvidence(): HeadlessExecutionEvidence {
    return Object.freeze({
      source: this.source,
      unavailable: Object.freeze([...this.unavailable]),
    });
  }

  override lookupMapInfo(mapSizeId: MapSizeId): MapInfo | null {
    return mapSizeId === this.mapSizeId ? this.mapInfo : null;
  }

  getAliveMajorIds(): number[] {
    return [...this.players];
  }

  emitRuntimeWarning(message: string): void {
    console.warn(message);
  }

  // Nullable policy and explicit unavailable results let callers retain uncertainty.
  isResourceRequiredForAge(): null {
    this.unavailable.add("isResourceRequiredForAge");
    return null;
  }

  generateOfficialDiscoveries() {
    this.unavailable.add("generateOfficialDiscoveries");
    return Object.freeze({ status: "unavailable", source: this.source } as const);
  }

  // Never manufacture a required value for a native-only read.
  private missing(method: EngineAdapterMethodKey): never {
    this.unavailable.add(method);
    throw new Error(`Headless execution cannot provide ${method}.`);
  }

  getTemperature(): never {
    return this.missing("getTemperature");
  }
  getVoronoiUtils(): never {
    return this.missing("getVoronoiUtils");
  }
  getFractalHeight(): never {
    return this.missing("getFractalHeight");
  }
  generateOfficialResources(): never {
    return this.missing("generateOfficialResources");
  }
  assignStartPositions(): never {
    return this.missing("assignStartPositions");
  }
  chooseStartSectors(): never {
    return this.missing("chooseStartSectors");
  }
  needHumanNearEquator(): never {
    return this.missing("needHumanNearEquator");
  }

  // Native effects can be requested without invalidating the authored offline plan.
  setMapInitData(): void {
    this.unavailable.add("setMapInitData");
  }
  addPlotTag(): void {
    this.unavailable.add("addPlotTag");
  }
  setPlotTag(): void {
    this.unavailable.add("setPlotTag");
  }
  createFractal(): void {
    this.unavailable.add("createFractal");
  }
  stampContinents(): void {
    this.unavailable.add("stampContinents");
  }
  generateCliffsFromElevation(): void {
    this.unavailable.add("generateCliffsFromElevation");
  }
  generateLakes(): void {
    this.unavailable.add("generateLakes");
  }
  designateBiomes(): void {
    this.unavailable.add("designateBiomes");
  }
  addFeatures(): void {
    this.unavailable.add("addFeatures");
  }
  generateSnow(): void {
    this.unavailable.add("generateSnow");
  }
  setStartPosition(): void {
    this.unavailable.add("setStartPosition");
  }
  assignAdvancedStartRegions(): void {
    this.unavailable.add("assignAdvancedStartRegions");
  }
  addFloodplains(): void {
    this.unavailable.add("addFloodplains");
  }
  recalculateFertility(): void {
    this.unavailable.add("recalculateFertility");
  }
}

/** Create one isolated simulation per run. No Civ7 runtime or recording hooks. */
export function createHeadlessAdapter(config: HeadlessAdapterConfig): HeadlessAdapter {
  return new HeadlessMap(config);
}
