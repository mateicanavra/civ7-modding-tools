import { CIV7_BROWSER_TABLES_V0, deriveCiv7CoastProjection, WATER_CLASS_COAST, WATER_CLASS_OCEAN } from "@civ7/map-policy";
import type { MapContext } from "@swooper/mapgen-core";

const DEFAULT_MAX_WATER_DRIFT_SHARE = 0.05;
const DEFAULT_SAMPLE_LIMIT = 16;

interface CoastProjectionSurface {
  waterClass: ArrayLike<number>;
}

type MapDimensions = Readonly<{ width: number; height: number }>;

type CoastTerrainEngine = Readonly<{
  getTerrainType: (x: number, y: number) => number;
  setTerrainType: (x: number, y: number, terrainType: number) => void;
  storeWaterData: () => void;
}>;

type CoastProjectionRepairSample = {
  index: number;
  x: number;
  y: number;
  expectedTerrain: number;
  actualTerrain: number;
};

type CoastProjectionRepairReport = {
  label: string;
  width: number;
  height: number;
  repairedCount: number;
  coastRepairCount: number;
  oceanRepairCount: number;
  samples: CoastProjectionRepairSample[];
};

interface WaterDriftPolicyOptions {
  /**
   * Maximum tolerated land/water classification mismatch share. A small drift
   * budget keeps Civ cache/readback quirks observable without making otherwise
   * playable maps fail generation.
   */
  maxMismatchShare?: number;
  sampleLimit?: number;
}

type WaterDriftSample = {
  index: number;
  x: number;
  y: number;
  expected: "land" | "water";
  actual: "land" | "water";
};

type WaterDriftReport = {
  label: string;
  width: number;
  height: number;
  totalTileCount: number;
  mismatchCount: number;
  mismatchShare: number;
  expectedLandWaterCount: number;
  expectedWaterLandCount: number;
  maxMismatchShare: number;
  withinPolicy: boolean;
  samples: WaterDriftSample[];
};

function expectedTerrainForWaterClass(waterClass: number): number | null {
  if (waterClass === WATER_CLASS_COAST) {
    return CIV7_BROWSER_TABLES_V0.terrainTypeIndices.TERRAIN_COAST;
  }
  if (waterClass === WATER_CLASS_OCEAN) {
    return CIV7_BROWSER_TABLES_V0.terrainTypeIndices.TERRAIN_OCEAN;
  }
  return null;
}

/**
 * Projects Civ7's water-mask convention into the land-mask convention used by
 * Standard product parity checks.
 */
export function landMaskFromWaterMask(waterMask: ArrayLike<number>): Uint8Array {
  return Uint8Array.from(waterMask, (isWater) => (isWater === 1 ? 0 : 1));
}

/**
 * Projects resolved water without promoting finite lake beds into marine shelf.
 * The physical lake footprint is complete coast water; native lake size/category
 * remains a later engine observation. Historical wetness is not a projection input.
 */
export function deriveResolvedCoastProjection(input: MapDimensions & Readonly<{
  exposedLandMask: ArrayLike<number>;
  externalWaterMask: ArrayLike<number>;
  lakeMask: ArrayLike<number>;
  shelfMask: ArrayLike<number>;
  coastalWater: ArrayLike<number>;
}>) {
  const shelfMask = Uint8Array.from(input.shelfMask, (shelf, cell) =>
    input.externalWaterMask[cell] === 1 ? shelf : 0
  );
  const coastalWater = Uint8Array.from(input.coastalWater, (coastal, cell) =>
    input.externalWaterMask[cell] === 1 ? coastal : 0
  );
  const projection = deriveCiv7CoastProjection({
    width: input.width,
    height: input.height,
    landMask: input.exposedLandMask,
    shelfMask,
    coastalWater,
  });
  for (let cell = 0; cell < projection.waterClass.length; cell++) {
    if (input.lakeMask[cell] === 1) projection.waterClass[cell] = WATER_CLASS_COAST;
  }
  return projection;
}

/** Certified physical water has no drift budget; native lake classification is separate. */
export function assertAcceptedLakeFootprint(
  dimensions: MapDimensions,
  acceptedLakeMask: ArrayLike<number>,
  currentWaterMask: ArrayLike<number>,
  currentTerrain: ArrayLike<number>,
  label: string
): void {
  const { width, height } = dimensions;
  for (let cell = 0; cell < width * height; cell++) {
    if (acceptedLakeMask[cell] !== 1) continue;
    if (
      currentWaterMask[cell] !== 1 ||
      currentTerrain[cell] !== CIV7_BROWSER_TABLES_V0.terrainTypeIndices.TERRAIN_COAST
    ) {
      throw new Error(
        `[${label}] certified accepted lake footprint lost at (${cell % width},${Math.floor(cell / width)}): water=${currentWaterMask[cell]}, terrain=${currentTerrain[cell]}.`
      );
    }
  }
}

/**
 * Restores the Standard recipe's authored coast and ocean terrain after Civ7 maintenance calls.
 *
 * Land terrain is deliberately skipped so mountains, hills, volcanoes, and natural wonders
 * remain owned by their projection steps. Callers derive the stable intended surface from
 * admitted Morphology products before this recipe-level parity policy runs.
 */
export function restoreProjectedCoastTerrain(
  dimensions: MapDimensions,
  context: Pick<MapContext, "trace" | "emitEvidence">,
  engine: CoastTerrainEngine,
  coastProjection: CoastProjectionSurface,
  label: string,
  options: { sampleLimit?: number } = {}
): CoastProjectionRepairReport {
  const { width, height } = dimensions;
  const sampleLimit = Math.max(0, options.sampleLimit ?? DEFAULT_SAMPLE_LIMIT);
  let repairedCount = 0;
  let coastRepairCount = 0;
  let oceanRepairCount = 0;
  const samples: CoastProjectionRepairSample[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const expectedTerrain = expectedTerrainForWaterClass(coastProjection.waterClass[index] | 0);
      if (expectedTerrain == null) continue;

      const actualTerrain = engine.getTerrainType(x, y) | 0;
      if (actualTerrain === expectedTerrain) continue;

      engine.setTerrainType(x, y, expectedTerrain);
      repairedCount += 1;
      if (expectedTerrain === CIV7_BROWSER_TABLES_V0.terrainTypeIndices.TERRAIN_COAST) {
        coastRepairCount += 1;
      }
      if (expectedTerrain === CIV7_BROWSER_TABLES_V0.terrainTypeIndices.TERRAIN_OCEAN) {
        oceanRepairCount += 1;
      }
      if (samples.length < sampleLimit) {
        samples.push({ index, x, y, expectedTerrain, actualTerrain });
      }
    }
  }

  if (repairedCount > 0) {
    engine.storeWaterData();
    const payload = {
      type: "map.projection.coastTerrainRestored",
      label,
      width,
      height,
      repairedCount,
      coastRepairCount,
      oceanRepairCount,
      samples,
    };
    context.trace.event(() => payload);
    context.emitEvidence?.(`[SWOOPER_MOD] COAST_TERRAIN_RESTORED_V1 ${JSON.stringify(payload)}`);
  }

  return {
    label,
    width,
    height,
    repairedCount,
    coastRepairCount,
    oceanRepairCount,
    samples,
  };
}

/**
 * Asserts that engine water classification matches the projected map surface.
 *
 * Map projection steps mutate Civ7 terrain through the adapter, then rely on
 * engine readback for gameplay continuity. The expected land mask must be the
 * projection surface for that specific lifecycle point, not always Morphology's
 * raw topography: resolved exposure admits initially wet ground becoming dry
 * and finite lakes remaining wet independently of their initial geometry. Pipeline
 * artifact admission or local construction owns mask cardinality before this check.
 */
export function assertNoWaterDrift(
  dimensions: MapDimensions,
  currentWaterMask: ArrayLike<number>,
  expectedLandMask: ArrayLike<number>,
  label: string
): void {
  const { width, height } = dimensions;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const expectsLand = expectedLandMask[idx] === 1;
      const isWater = currentWaterMask[idx] === 1;
      if (expectsLand && isWater) {
        throw new Error(
          `[${label}] drift: expected land but adapter reports water at (${x},${y}).`
        );
      }
      if (!expectsLand && !isWater) {
        throw new Error(
          `[${label}] drift: expected water but adapter reports land at (${x},${y}).`
        );
      }
    }
  }
}

/**
 * Captures bounded engine water classification drift against the projected map surface.
 *
 * Some lifecycle calls can expose small engine readback/cache deltas after the
 * owning projection has stamped terrain. Those deltas should be observable and
 * bounded without forcing generation to fail for every playable mismatch. Input
 * admission remains upstream; this helper owns only parity evidence.
 */
function captureWaterDriftReport(
  dimensions: MapDimensions,
  currentWaterMask: ArrayLike<number>,
  expectedLandMask: ArrayLike<number>,
  label: string,
  options: WaterDriftPolicyOptions = {}
): WaterDriftReport {
  const { width, height } = dimensions;
  const size = width * height;
  const maxMismatchShare = options.maxMismatchShare ?? DEFAULT_MAX_WATER_DRIFT_SHARE;
  const sampleLimit = Math.max(0, options.sampleLimit ?? DEFAULT_SAMPLE_LIMIT);

  let mismatchCount = 0;
  let expectedLandWaterCount = 0;
  let expectedWaterLandCount = 0;
  const samples: WaterDriftSample[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const expectsLand = expectedLandMask[idx] === 1;
      const isWater = currentWaterMask[idx] === 1;

      if (expectsLand && isWater) {
        mismatchCount += 1;
        expectedLandWaterCount += 1;
        if (samples.length < sampleLimit) {
          samples.push({ index: idx, x, y, expected: "land", actual: "water" });
        }
        continue;
      }

      if (!expectsLand && !isWater) {
        mismatchCount += 1;
        expectedWaterLandCount += 1;
        if (samples.length < sampleLimit) {
          samples.push({ index: idx, x, y, expected: "water", actual: "land" });
        }
      }
    }
  }

  const mismatchShare = mismatchCount / size;
  return {
    label,
    width,
    height,
    totalTileCount: size,
    mismatchCount,
    mismatchShare: Number(mismatchShare.toFixed(6)),
    expectedLandWaterCount,
    expectedWaterLandCount,
    maxMismatchShare,
    withinPolicy: mismatchShare <= maxMismatchShare,
    samples,
  };
}

/**
 * Compares engine land/water readback with expected truth, emits diagnostics on any mismatch, and
 * throws only when the configured mismatch-share ceiling is exceeded.
 */
export function assertWaterDriftWithinPolicy(
  dimensions: MapDimensions,
  context: Pick<MapContext, "trace" | "emitEvidence">,
  currentWaterMask: ArrayLike<number>,
  expectedLandMask: ArrayLike<number>,
  label: string,
  options: WaterDriftPolicyOptions = {}
): WaterDriftReport {
  const report = captureWaterDriftReport(
    dimensions,
    currentWaterMask,
    expectedLandMask,
    label,
    options
  );

  if (report.mismatchCount > 0) {
    const payload = {
      type: "map.projection.waterDrift",
      ...report,
    };
    context.trace.event(() => payload);
    context.emitEvidence?.(`[SWOOPER_MOD] WATER_DRIFT_POLICY_V1 ${JSON.stringify(payload)}`);
  }

  if (!report.withinPolicy) {
    const sample = report.samples
      .map((entry) => `(${entry.x},${entry.y}) expected ${entry.expected} actual ${entry.actual}`)
      .join("; ");
    throw new Error(
      `[${label}] land/water drift ${report.mismatchCount}/${report.totalTileCount} (${(
        report.mismatchShare * 100
      ).toFixed(2)}%) exceeds policy max ${(report.maxMismatchShare * 100).toFixed(
        2
      )}%; expectedLandWater=${report.expectedLandWaterCount}; expectedWaterLand=${
        report.expectedWaterLandCount
      }; sample: ${sample}`
    );
  }

  return report;
}
