import { createEmptyWaterFixture } from "../../morphology/features/fixtures/surface-water.js";
import { describe, expect, it } from "bun:test";

import { createMockAdapter } from "@civ7/adapter/testing";
import { NATURAL_WONDER_CATALOG } from "@civ7/map-policy";
import { artifacts as pedologyArtifacts } from "../../../../../../src/domain/ecology/modules/pedology/artifacts/index.js";
import { artifacts as climateArtifacts } from "../../../../../../src/domain/hydrology/modules/climate/artifacts/index.js";
import { artifacts as hydrographyArtifacts } from "../../../../../../src/domain/hydrology/modules/hydrography/artifacts/index.js";
import { artifacts as morphologyLandformsArtifacts } from "../../../../../../src/domain/morphology/modules/landforms/artifacts/index.js";
import { artifacts as morphologyErosionArtifacts } from "../../../../../../src/domain/morphology/modules/erosion/artifacts/index.js";
import { artifacts as morphologyShelfArtifacts } from "../../../../../../src/domain/morphology/modules/shelf/artifacts/index.js";
import { artifacts as morphologyCoastsArtifacts } from "../../../../../../src/domain/morphology/modules/coasts/artifacts/index.js";
import { artifacts as placementRegionArtifacts } from "../../../../../../src/domain/placement/modules/regions/artifacts/index.js";
import { artifacts as placementStartArtifacts } from "../../../../../../src/domain/placement/modules/starts/artifacts/index.js";
import placement from "../../../../../../src/domain/placement/router.js";
import { artifacts as resourceSiteArtifacts } from "../../../../../../src/domain/resources/modules/sites/artifacts/index.js";
import { createMapContext, type MapContext } from "@civ7/mapgen-core";
import { readArtifact, type Static, type StepRuntimeOps } from "@civ7/mapgen-core/authoring";
import {
  buildStepTestDependencies,
  normalizeOperationSelectionForTest,
  publishTestArtifact,
  withStepExecutionForTest,
} from "@civ7/mapgen-core/testing";

import standardRecipe from "../../../../../../src/recipes/standard/recipe.js";
import { AssignStartsStep } from "../../../../../../src/recipes/standard/stages/placement/steps/assign-starts/step.js";
import { TEST_GAME_SEED, TEST_MAP_SEED, TEST_MAP_SIZE } from "../../../../../setup.js";
import {
  createStandardRecipeTestInitialSetup,
  standardMapConfig,
} from "../../../fixtures/standard-recipe.js";

type AssignStartsConfig = Static<(typeof AssignStartsStep.contract)["schema"]>;
type AssignStartsOps = StepRuntimeOps<NonNullable<(typeof AssignStartsStep.contract)["ops"]>>;
type LandTile = readonly [x: number, y: number];
type RiverSource = readonly [x: number, y: number, riverClass: "MINOR" | "NAVIGABLE"];

const ASSIGN_STARTS_OP_CONTRACTS = AssignStartsStep.contract.ops!;
const ASSIGN_STARTS_OPS = placement.starts.ops.bind(
  ASSIGN_STARTS_OP_CONTRACTS
) satisfies AssignStartsOps;

function assignStartsConfig(
  configure?: (config: (typeof placement.starts.ops.planStarts.defaultConfig)["config"]) => void
): AssignStartsConfig {
  const selection = structuredClone(placement.starts.ops.planStarts.defaultConfig);
  selection.config.minContiguousLandTiles = 12;
  selection.config.minExpansionLandTiles = 6;
  selection.config.minIslandClusterLandTiles = 8;
  selection.config.maxIslandStartCoastDistance = 1;
  selection.config.spacingFloorTiles = 2;
  selection.config.desiredSpacingTiles = 4;
  configure?.(selection.config);
  return {
    starts: normalizeOperationSelectionForTest(placement.starts.ops.planStarts, selection),
    supportRequirements: { supportFloor: 0, supportRadiusTiles: 4, equityTolerance: 8 },
  };
}

function createAssignStartsContext(alivePlayerIds: readonly number[]) {
  const adapter = createMockAdapter({
    ...TEST_MAP_SIZE.dimensions,
    mapInfo: TEST_MAP_SIZE.mapInfo,
    mapSizeId: TEST_MAP_SIZE.id,
    aliveMajorPlayerIds: alivePlayerIds,
  });
  const plan = standardRecipe.compile(
    createStandardRecipeTestInitialSetup({
      preset: TEST_MAP_SIZE,
      mapSeed: TEST_MAP_SEED,
      gameSeed: TEST_GAME_SEED,
      aliveMajorPlayerIds: alivePlayerIds,
    }),
    standardMapConfig.config
  );
  const context = createMapContext({
    setup: plan.setup,
    adapter,
  });
  return { adapter, context };
}

function publishAssignStartsInputs(
  context: MapContext,
  landTiles: readonly LandTile[],
  acceptedLakeTiles: readonly LandTile[],
  riverSources: readonly RiverSource[]
): void {
  const { width, height } = context.setup.dimensions;
  const size = width * height;
  const landMask = new Uint8Array(size);
  const landmassIdByTile = new Int32Array(size).fill(-1);
  const slotByTile = new Uint8Array(size);
  const coastalLand = new Uint8Array(size);
  for (const [x, y] of landTiles) {
    const plotIndex = y * width + x;
    landMask[plotIndex] = 1;
    landmassIdByTile[plotIndex] = 0;
    slotByTile[plotIndex] = 1;
    coastalLand[plotIndex] = 1;
  }
  const xs = landTiles.map(([x]) => x);
  const ys = landTiles.map(([, y]) => y);
  const landmasses =
    landTiles.length === 0
      ? []
      : [
          {
            id: 0,
            tileCount: landTiles.length,
            coastlineLength: 0,
            bbox: {
              west: Math.min(...xs),
              east: Math.max(...xs),
              south: Math.min(...ys),
              north: Math.max(...ys),
            },
          },
        ];

  publishTestArtifact(context, resourceSiteArtifacts.resourcePlan, {
    width,
    height,
    seed: TEST_MAP_SEED,
    plannedCount: 0,
    rotationCount: 0,
    rangeFloorCount: 0,
    regionMinimumCount: 0,
    siteSpacingTiles: 0,
    equitySkippedSiteCount: 0,
    intents: [],
    perType: [],
    regionMinimums: [],
    settings: {
      density: 1,
      sparsity: 0,
      rarityFidelity: 1,
      perTypeSpacingFloorScale: 1,
      equityMaxDensityRatio: 1,
      affinityRuleCount: 0,
      affinityRules: [],
    },
  });
  publishTestArtifact(context, placementRegionArtifacts.landmassRegionSlotByTile, {
    slotByTile,
  });
  publishTestArtifact(context, morphologyErosionArtifacts.topography, {
    elevation: Int16Array.from(landMask, (land) => (land === 1 ? 500 : 0)),
    seaLevel: 0,
    landMask,
    externalWaterMask: Uint8Array.from(landMask, (land) => (land === 0 ? 1 : 0)),
    bathymetry: new Int16Array(size),
  });
  publishTestArtifact(context, morphologyLandformsArtifacts.landmasses, {
    landmasses,
    landmassIdByTile,
  });
  publishTestArtifact(context, morphologyLandformsArtifacts.mountains, {
    mountainMask: new Uint8Array(size),
    mountainRegionMask: new Uint8Array(size),
    mountainRegionIdByTile: new Int32Array(size).fill(-1),
    hillMask: new Uint8Array(size),
    foothillMask: new Uint8Array(size),
    roughLandMask: new Uint8Array(size),
    orogenyPotential: new Uint8Array(size),
    fracturePotential: new Uint8Array(size),
    roughnessPotential: new Uint8Array(size),
  });
  publishTestArtifact(context, morphologyLandformsArtifacts.volcanoes, {
    volcanoMask: new Uint8Array(size),
    volcanoes: [],
  });
  publishTestArtifact(context, morphologyShelfArtifacts.shelf, {
    shelfMask: new Uint8Array(size),
    coastalLand,
    coastalWater: new Uint8Array(size),
    distanceToCoast: new Uint16Array(size),
  });
  publishTestArtifact(context, morphologyCoastsArtifacts.resolvedCoastline, {
    coastalLand,
    coastalWater: new Uint8Array(size),
    distanceToCoast: new Uint16Array(size),
  });
  const riverClass = new Uint8Array(size);
  const flowDir = new Int32Array(size).fill(-1);
  const minorRiverMask = new Uint8Array(size);
  const navigableRiverMask = new Uint8Array(size);
  for (const [x, y, kind] of riverSources) {
    const plotIndex = y * width + x;
    riverClass[plotIndex] = kind === "MINOR" ? 1 : 2;
    flowDir[plotIndex] = plotIndex + 1;
    (kind === "MINOR" ? minorRiverMask : navigableRiverMask)[plotIndex] = 1;
  }
  publishTestArtifact(context, hydrographyArtifacts.hydrography, {
    ...createEmptyWaterFixture(width, height).hydrography,
    exposedLandMask: landMask,
    riverClass,
    flowDir,
  });
  publishTestArtifact(context, hydrographyArtifacts.projectedRivers, {
    model: "certified-sill-spill",
    width,
    height,
    riverMask: navigableRiverMask,
    nativeMinorRiverMask: minorRiverMask,
    plannedMinorRiverMask: minorRiverMask,
    plannedMajorRiverMask: navigableRiverMask,
    plannedMinorRiverTileCount: riverSources.filter(([, , kind]) => kind === "MINOR").length,
    plannedMajorRiverTileCount: riverSources.filter(([, , kind]) => kind === "NAVIGABLE").length,
    authoredSourceCount: riverSources.length,
    writes: riverSources.map(([x, y, riverClass]) => ({
      sourceCell: y * width + x,
      receiverCell: y * width + x + 1,
      direction: "EAST" as const,
      riverClass,
    })),
    wetTransitionWrites: [],
    wetTransitionDispositions: [],
  });
  const acceptedLakeMask = new Uint8Array(size);
  for (const [x, y] of acceptedLakeTiles) acceptedLakeMask[y * width + x] = 1;
  publishTestArtifact(context, hydrographyArtifacts.projectedLakes, { lakeMask: acceptedLakeMask });
  publishTestArtifact(context, climateArtifacts.climateIndices, {
    localSurfaceWaterOpportunity: new Float32Array(size),
    surfaceTemperatureC: new Float32Array(size).fill(16),
    // Constant synthetic thermal profile.
    coldestMonthMeanSurfaceTemperatureC: new Float32Array(size).fill(16),
    effectiveMoisture: new Float32Array(size).fill(0.5),
    plantEffectiveMoisture: new Float32Array(size).fill(0.5),
    pet: new Float32Array(size),
    aridityIndex: new Float32Array(size).fill(0.5),
    plantWaterStress: new Float32Array(size).fill(0.5),
    freezeIndex: new Float32Array(size),
  });
  publishTestArtifact(context, pedologyArtifacts.pedology, {
    width,
    height,
    soilType: new Uint8Array(size),
    fertility: new Float32Array(size).fill(0.5),
  });
}

function runAssignStartsStep(
  context: MapContext,
  landTiles: readonly LandTile[],
  config: AssignStartsConfig = assignStartsConfig(),
  ops: AssignStartsOps = ASSIGN_STARTS_OPS,
  acceptedLakeTiles: readonly LandTile[] = [],
  riverSources: readonly RiverSource[] = []
): void {
  withStepExecutionForTest(context, AssignStartsStep, (stepContext) => {
    publishAssignStartsInputs(stepContext, landTiles, acceptedLakeTiles, riverSources);
    AssignStartsStep.run(
      stepContext,
      config,
      ops,
      buildStepTestDependencies(AssignStartsStep, stepContext)
    );
  });
}

describe("assign starts step", () => {
  it("forwards immutable authored NAV intent without changing physical land, minor rivers or shallow transit", () => {
    const landTiles = Array.from(
      { length: 80 },
      (_value, i) => [1 + (i % 10), 1 + Math.floor(i / 10)] as const
    );
    const { context } = createAssignStartsContext([4]);
    const { width } = context.setup.dimensions;
    withStepExecutionForTest(context, AssignStartsStep, (stepContext) => {
      publishAssignStartsInputs(stepContext, landTiles, [[20, 20]], [
        [3, 3, "NAVIGABLE"],
        [7, 5, "MINOR"],
      ]);
      const deps = buildStepTestDependencies(AssignStartsStep, stepContext);
      const projectedRivers = deps.artifacts.projectedRivers.read();
      const hydrography = deps.artifacts.hydrography.read();
      const navBefore = Array.from(projectedRivers.riverMask);
      const landBefore = Array.from(hydrography.exposedLandMask);
      const inspectingOps: AssignStartsOps = {
        starts: (input, selection) => {
          expect(input.navigableRiverMask).toBe(projectedRivers.riverMask);
          expect(input.landMask).toBe(hydrography.exposedLandMask);
          expect(input.navigableRiverMask[3 * width + 3]).toBe(1);
          expect(input.landMask[3 * width + 3]).toBe(1);
          expect(input.riverClass![3 * width + 3]).toBe(2);
          expect(input.navigableRiverMask[5 * width + 7]).toBe(0);
          expect(input.riverClass![5 * width + 7]).toBe(1);
          expect(input.firstAgeTransitMask[3 * width + 3]).toBe(1);
          expect(input.firstAgeTransitMask[3 * width + 11]).toBe(1);
          expect(input.firstAgeTransitMask[20 * width + 20]).toBe(1);
          expect(input.firstAgeTransitMask[20 * width + 21]).toBe(0);
          expect(input.lakeMask![20 * width + 20]).toBe(1);
          expect("shelfMask" in input).toBe(false);
          const plan = ASSIGN_STARTS_OPS.starts(input, selection);
          expect(plan.candidates.some(({ plotIndex }) => plotIndex === 3 * width + 3)).toBe(false);
          expect(plan.candidates.some(({ plotIndex }) => plotIndex === 5 * width + 7)).toBe(true);
          expect(
            plan.candidates.find(({ plotIndex }) => plotIndex === 3 * width + 4)?.components.freshwater
          ).toBe(0.8);
          expect(Array.from(projectedRivers.riverMask)).toEqual(navBefore);
          expect(Array.from(hydrography.exposedLandMask)).toEqual(landBefore);
          return plan;
        },
      };
      AssignStartsStep.run(stepContext, assignStartsConfig(), inspectingOps, deps);
    });
    const assignment = readArtifact(context, placementStartArtifacts.startAssignment);
    expect(assignment.assigned).toBe(1);
    expect(assignment.positions).not.toContain(3 * width + 3);
    expect(assignment.rejectionCounts).toContainEqual({ reason: "navigable-river", count: 1 });
  });

  it("stamps every planned seat with the operation-owned player and plot identities", () => {
    const landTiles = Array.from(
      { length: 80 },
      (_value, index) => [1 + (index % 10), 1 + Math.floor(index / 10)] as const
    );
    const { adapter, context } = createAssignStartsContext([4, 9]);

    runAssignStartsStep(context, landTiles);
    const assignment = readArtifact(context, placementStartArtifacts.startAssignment);

    expect(assignment).toMatchObject({
      assigned: 2,
      unseatedCount: 0,
      status: "full",
    });
    expect(assignment.seats).toHaveLength(2);
    expect(adapter.calls.setStartPosition.map(({ playerId }) => playerId).sort()).toEqual([4, 9]);
    expect(
      adapter.calls.setStartPosition.map(({ plotIndex }) => plotIndex).sort((a, b) => a - b)
    ).toEqual([...assignment.positions].sort((a, b) => a - b));
  });

  it("limits the region reassignment warning to the selected resource support band", () => {
    const { adapter, context } = createAssignStartsContext([4, 9]);
    const landTiles = Array.from(
      { length: 80 },
      (_value, index) => [1 + (index % 10), 1 + Math.floor(index / 10)] as const
    );
    const config = assignStartsConfig();
    config.supportRequirements = { supportFloor: 0, supportRadiusTiles: 1, equityTolerance: 0 };
    runAssignStartsStep(context, landTiles, config, {
      starts: (input, selection) => {
        // Only the corner at (1, 1) borders the resource at (1, 0).
        // That band cannot seat both players, but the corner is a regular candidate.
        const slotByTile = input.slotByTile.slice();
        slotByTile[input.width + 1] = 2;
        const plan = ASSIGN_STARTS_OPS.starts(
          { ...input, slotByTile, plannedResourcePlotIndices: [1] },
          selection
        );
        expect(plan.candidates.some((tile) => tile.regionSlot === 2)).toBe(true);
        return plan;
      },
    });

    expect(adapter.calls.emitRuntimeWarning).toContain(
      "[Placement] 1 seat(s) region-reassigned (seat indices: 1). " +
        "The requested landmass region had no regular start candidates in the selected resource support band."
    );
  });

  it("excludes natural wonders observed on the current feature layer", () => {
    const landTiles = Array.from(
      { length: 80 },
      (_value, index) => [1 + (index % 10), 1 + Math.floor(index / 10)] as const
    );
    const { context: baselineContext } = createAssignStartsContext([4]);

    runAssignStartsStep(baselineContext, landTiles);
    const baselineAssignment = readArtifact(
      baselineContext,
      placementStartArtifacts.startAssignment
    );
    const baselinePlotIndex = baselineAssignment.positions[0]!;
    expect(baselinePlotIndex).toBeGreaterThanOrEqual(0);

    const { adapter, context: observedContext } = createAssignStartsContext([4]);
    const { width } = TEST_MAP_SIZE.dimensions;
    const y = Math.floor(baselinePlotIndex / width);
    const x = baselinePlotIndex - y * width;
    const naturalWonderFeatureType = NATURAL_WONDER_CATALOG[0]!.featureType;
    adapter.setFeatureType(x, y, {
      Feature: naturalWonderFeatureType,
      Direction: -1,
      Elevation: 0,
    });

    runAssignStartsStep(observedContext, landTiles);
    const observedAssignment = readArtifact(
      observedContext,
      placementStartArtifacts.startAssignment
    );

    expect(adapter.readCurrentMapFeatureTypes()[baselinePlotIndex]).toBe(naturalWonderFeatureType);
    expect(observedAssignment.positions[0]).not.toBe(baselinePlotIndex);
    expect(adapter.calls.setStartPosition.map(({ plotIndex }) => plotIndex)).not.toContain(
      baselinePlotIndex
    );
  });

  it("publishes zero-assignment evidence before refusing to complete", () => {
    const { context } = createAssignStartsContext([4]);

    expect(() => runAssignStartsStep(context, [])).toThrow(
      /Start assignment incomplete: assigned 0 of 1 seat\(s\), with 1 unseated/
    );
    const assignment = readArtifact(context, placementStartArtifacts.startAssignment);
    expect(assignment).toMatchObject({
      assigned: 0,
      unseatedCount: 1,
      status: "degraded",
    });
  });

  it("publishes NAV exhaustion before refusing to stamp any physical-land founder", () => {
    const landTiles = Array.from(
      { length: 80 },
      (_value, i) => [1 + (i % 10), 1 + Math.floor(i / 10)] as const
    );
    const { adapter, context } = createAssignStartsContext([4, 9]);
    const riverSources = landTiles.map(([x, y]) => [x, y, "NAVIGABLE"] as const);
    expect(() =>
      runAssignStartsStep(context, landTiles, assignStartsConfig(), ASSIGN_STARTS_OPS, [], riverSources)
    ).toThrow(
      /Start assignment incomplete: assigned 0 of 2 seat\(s\), with 2 unseated/
    );
    const assignment = readArtifact(context, placementStartArtifacts.startAssignment);
    expect(assignment).toMatchObject({
      assigned: 0,
      unseatedCount: 2,
      status: "degraded",
      candidateCount: 0,
    });
    expect(assignment.seats.map((seat) => seat.playerId)).toEqual([4, 9]);
    expect(
      assignment.seats.every((seat) =>
        seat.plotIndex === -1 && !seat.imputedFlags.includes("resource-support-unresolved")
      )
    ).toBe(true);
    expect(assignment.rejectionCounts).toContainEqual({ reason: "navigable-river", count: 80 });
    expect(adapter.calls.setStartPosition).toHaveLength(0);
  });

  it("publishes isolated-island rejection before refusing an otherwise resource-free fallback", () => {
    const { adapter, context } = createAssignStartsContext([4]);
    expect(() => runAssignStartsStep(context, [[2, 2], [3, 2], [2, 3]])).toThrow(
      /Start assignment incomplete: assigned 0 of 1 seat\(s\), with 1 unseated/
    );
    const assignment = readArtifact(context, placementStartArtifacts.startAssignment);
    expect(assignment.rejectionCounts).toContainEqual({ reason: "no-reachable-expansion", count: 3 });
    expect(assignment.seats[0]!.imputedFlags).not.toContain("resource-support-unresolved");
    expect(adapter.calls.setStartPosition).toHaveLength(0);
  });

  it("publishes resource refusal evidence before rejecting a landful but resource-free map", () => {
    const { adapter, context } = createAssignStartsContext([4]);
    const config = assignStartsConfig((selection) => {
      selection.minExpansionLandTiles = 3;
    });
    config.supportRequirements = { supportFloor: 2, supportRadiusTiles: 4, equityTolerance: 2 };

    expect(() =>
      runAssignStartsStep(
        context,
        [
          [2, 2],
          [3, 2],
          [3, 3],
        ],
        config
      )
    ).toThrow(/No complete start set meets the admitted resource support floor and equity band/);
    const assignment = readArtifact(context, placementStartArtifacts.startAssignment);
    expect(assignment.assigned).toBe(0);
    expect(assignment.seats[0]!.imputedFlags).toContain("resource-support-unresolved");
    expect(
      assignment.rejectionCounts.find((row) => row.reason === "resource-support-floor")?.count
    ).toBe(3);
    expect(adapter.calls.setStartPosition).toHaveLength(0);
  });

  it("publishes partial assignment evidence before refusing to complete", () => {
    const { adapter, context } = createAssignStartsContext([4, 9, 11]);
    const config = assignStartsConfig((selection) => {
      selection.spacingFloorTiles = 1;
      selection.desiredSpacingTiles = 2;
      selection.minExpansionLandTiles = 2;
    });

    expect(() =>
      runAssignStartsStep(
        context,
        [
          [2, 2],
          [3, 2],
        ],
        config
      )
    ).toThrow(/Start assignment incomplete: assigned 2 of 3 seat\(s\), with 1 unseated/);
    const assignment = readArtifact(context, placementStartArtifacts.startAssignment);

    expect(assignment).toMatchObject({
      assigned: 2,
      unseatedCount: 1,
      status: "degraded",
    });
    expect(adapter.calls.setStartPosition).toHaveLength(2);
  });

  it("publishes empty assignment evidence before rejecting a run with no player seats", () => {
    const { context } = createAssignStartsContext([4]);
    const emptySeatOps: AssignStartsOps = {
      starts: (input, selection) => {
        const plan = ASSIGN_STARTS_OPS.starts(input, selection);
        return {
          ...plan,
          seats: [],
          fairnessReport: {
            ...plan.fairnessReport,
            parity: [],
          },
          status: "full",
        };
      },
    };

    expect(() =>
      runAssignStartsStep(context, [[2, 2]], assignStartsConfig(), emptySeatOps)
    ).toThrow(/Start assignment incomplete: assigned 0 of 0 seat\(s\), with 0 unseated/);
    const assignment = readArtifact(context, placementStartArtifacts.startAssignment);
    expect(assignment).toMatchObject({
      seats: [],
      assigned: 0,
      unseatedCount: 0,
    });
  });
});
