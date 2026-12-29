import { describe, expect, it } from "bun:test";
import type {
  CurrentMapElevationSnapshot,
  RiverFinalizationArgs,
  RiverWriteIntent,
} from "@civ7/adapter";
import { MockAdapter } from "@civ7/adapter/testing";
import { getCiv7StandardMapSizePreset } from "@civ7/map-policy";
import { artifacts as placementStartArtifacts } from "../../../src/domain/placement/modules/starts/artifacts/index.js";
import { artifacts as resourceDemandArtifacts } from "../../../src/domain/resources/modules/demand/artifacts/index.js";
import { artifacts as resourceSiteArtifacts } from "../../../src/domain/resources/modules/sites/artifacts/index.js";
import { artifacts as resourceSupportArtifacts } from "../../../src/domain/resources/modules/support/artifacts/index.js";
import { deriveStepSeed } from "@swooper/mapgen-core";
import { readArtifact } from "@swooper/mapgen-core/authoring";
import { Value } from "typebox/value";
import { projectSwooperMapConfigCatalog } from "../../../src/authoring/index.js";

import {
  STANDARD_NATURAL_WONDER_PLACEMENT_METRIC_KEY,
  type StandardNaturalWonderPlacementMeasurements,
  StandardNaturalWonderPlacementMeasurementsSchema,
} from "../../../src/recipes/standard/metrics/families/placement/natural-wonder-placement.js";
import {
  STANDARD_RESOURCE_PLACEMENT_METRIC_KEY,
  type StandardResourcePlacementMeasurements,
  StandardResourcePlacementMeasurementsSchema,
} from "../../../src/recipes/standard/metrics/families/placement/resource-placement.js";
import { TEST_GAME_SEED, TEST_MAP_SEED } from "../../setup.js";
import { runStandardRecipeTestMap, standardMapConfig } from "./fixtures/standard-recipe.js";
import {
  STANDARD_ELEVATION_POST_WRITE_METRIC_KEY,
  STANDARD_ELEVATION_FINAL_METRIC_KEY,
  type StandardElevationProjectionMeasurements,
  StandardElevationProjectionMeasurementsSchema,
} from "../../../src/recipes/standard/metrics/families/elevation-projection.js";

const catalogCases = projectSwooperMapConfigCatalog().map(({ canonicalConfig }) => ({
  id: canonicalConfig.id,
  mapConfig: canonicalConfig,
}));

describe("Standard recipe generation", () => {
  it.each(
    catalogCases
  )("generates cliffs once after final elevation retention, river finalization, and wonder placement for $id", ({
    mapConfig,
  }) => {
    class ExplicitElevationRecipeAdapter extends MockAdapter {
      readonly elevationEvents: string[] = [];
      rainfallWrites = 0;
      override setRainfall(x: number, y: number, rainfall: number): void {
        this.rainfallWrites += 1;
        super.setRainfall(x, y, rainfall);
      }
      buildElevation(): void {
        throw new Error("Stock elevation must not run in the Standard recipe.");
      }
      override setElevation(values: readonly number[]): void {
        this.elevationEvents.push("setElevation");
        super.setElevation(values);
      }
      override generateCliffsFromElevation(): void {
        this.elevationEvents.push("generateCliffsFromElevation");
        super.generateCliffsFromElevation();
      }
      override setRiverInfo(intent: RiverWriteIntent): void {
        this.elevationEvents.push("setRiverInfo");
        super.setRiverInfo(intent);
      }
      override finalizeRivers(args: RiverFinalizationArgs): void {
        this.elevationEvents.push("finalizeRivers");
        super.finalizeRivers(args);
      }
      override modelRivers(minLength: number, maxLength: number, navigableTerrain: number): void {
        this.elevationEvents.push("modelRivers");
        super.modelRivers(minLength, maxLength, navigableTerrain);
      }
      override placeNaturalWonder(
        x: number,
        y: number,
        featureType: number,
        direction: number,
        elevation?: number
      ) {
        this.elevationEvents.push("placeNaturalWonder");
        return super.placeNaturalWonder(x, y, featureType, direction, elevation);
      }
      override validateAndFixTerrain(): void {
        if (this.calls.setElevation.length > 0) this.elevationEvents.push("validateAndFixTerrain");
        super.validateAndFixTerrain();
      }
      override recalculateAreas(): void {
        if (this.calls.setElevation.length === 2) this.elevationEvents.push("recalculateAreas");
        super.recalculateAreas();
      }
      override storeWaterData(): void {
        if (this.calls.setElevation.length === 2) this.elevationEvents.push("storeWaterData");
        super.storeWaterData();
      }
      override readCurrentMapElevationSnapshot(): CurrentMapElevationSnapshot {
        this.elevationEvents.push("readCurrentMapElevationSnapshot");
        return super.readCurrentMapElevationSnapshot();
      }
    }
    const measured = new Map<string, StandardElevationProjectionMeasurements>();
    let metricFailure: unknown;
    const { adapter, preset } = runStandardRecipeTestMap({
      mapConfig,
      createAdapter: ({ preset, mapInfo, mapSeed, aliveMajorPlayerIds, plotEffectTypes }) =>
        new ExplicitElevationRecipeAdapter({
          ...preset.dimensions,
          mapInfo,
          mapSizeId: preset.id,
          rngSeed: mapSeed,
          aliveMajorPlayerIds,
          plotEffectTypes,
        }),
      execution: {
        facets: {
          metrics: (projection) => {
            for (const key of [
              STANDARD_ELEVATION_POST_WRITE_METRIC_KEY,
              STANDARD_ELEVATION_FINAL_METRIC_KEY,
            ]) {
              if (projection[key] !== undefined)
                measured.set(
                  key,
                  Value.Parse(StandardElevationProjectionMeasurementsSchema, projection[key])
                );
            }
          },
          onError: ({ facet, error }) => {
            if (facet === "metrics") metricFailure = error;
          },
        },
      },
    });
    if (metricFailure !== undefined) throw metricFailure;
    expect(adapter.calls.setElevation.length).toBe(2);
    expect(adapter.rainfallWrites).toBe(preset.dimensions.width * preset.dimensions.height);
    expect(adapter.calls.generateCliffsFromElevation).toBe(1);
    expect(adapter.elevationEvents.slice(0, 2)).toEqual([
      "setElevation",
      "readCurrentMapElevationSnapshot",
    ]);
    expect(adapter.calls.setRiverInfo.length).toBeGreaterThan(0);
    expect(adapter.calls.finalizeRivers).toEqual([[false, 25, 2, 2]]);
    expect(adapter.elevationEvents).not.toContain("modelRivers");
    expect(adapter.elevationEvents.indexOf("setRiverInfo")).toBeGreaterThan(1);
    expect(adapter.elevationEvents.lastIndexOf("setRiverInfo")).toBeLessThan(
      adapter.elevationEvents.indexOf("finalizeRivers")
    );
    expect(adapter.elevationEvents.indexOf("generateCliffsFromElevation")).toBeGreaterThan(
      adapter.elevationEvents.indexOf("finalizeRivers")
    );
    const maintenanceWrite = adapter.elevationEvents.lastIndexOf("setElevation");
    expect(adapter.elevationEvents.slice(maintenanceWrite, maintenanceWrite + 4)).toEqual([
      "setElevation",
      "generateCliffsFromElevation",
      "recalculateAreas",
      "storeWaterData",
    ]);
    expect(maintenanceWrite).toBeGreaterThan(
      adapter.elevationEvents.lastIndexOf("placeNaturalWonder")
    );
    expect(maintenanceWrite).toBeGreaterThan(
      adapter.elevationEvents.lastIndexOf("validateAndFixTerrain")
    );
    expect(adapter.elevationEvents[maintenanceWrite - 1]).toBe("readCurrentMapElevationSnapshot");
    expect(adapter.elevationEvents.lastIndexOf("readCurrentMapElevationSnapshot")).toBeGreaterThan(
      adapter.elevationEvents.indexOf("generateCliffsFromElevation")
    );
    for (const key of [
      STANDARD_ELEVATION_POST_WRITE_METRIC_KEY,
      STANDARD_ELEVATION_FINAL_METRIC_KEY,
    ]) {
      expect(measured.get(key)).toMatchObject({
        source: "mock",
        status: "mock-only",
        mismatchCount: 0,
        unplannedNativeLakeMismatchCount: 0,
      });
    }
  }, 30_000);

  it("runs the selected test map through terminal placement product evidence", () => {
    let naturalWonderPlacement: StandardNaturalWonderPlacementMeasurements | undefined;
    let resourcePlacement: StandardResourcePlacementMeasurements | undefined;
    let metricFailure: unknown;
    const { context, adapter, preset } = runStandardRecipeTestMap({
      execution: {
        facets: {
          metrics: (projection) => {
            const naturalWonderCandidate = projection[STANDARD_NATURAL_WONDER_PLACEMENT_METRIC_KEY];
            if (naturalWonderCandidate !== undefined) {
              naturalWonderPlacement = Value.Parse(
                StandardNaturalWonderPlacementMeasurementsSchema,
                naturalWonderCandidate
              );
            }
            const candidate = projection[STANDARD_RESOURCE_PLACEMENT_METRIC_KEY];
            if (candidate !== undefined) {
              resourcePlacement = Value.Parse(
                StandardResourcePlacementMeasurementsSchema,
                candidate
              );
            }
          },
          onError: ({ facet, error }) => {
            if (facet === "metrics") metricFailure = error;
          },
        },
      },
    });
    if (metricFailure !== undefined) throw metricFailure;
    if (naturalWonderPlacement === undefined) {
      throw new Error("Standard generation did not emit terminal natural-wonder evidence.");
    }
    if (resourcePlacement === undefined) {
      throw new Error("Standard generation did not emit terminal resource-placement evidence.");
    }
    const starts = readArtifact(context, placementStartArtifacts.startAssignment);
    expect(starts.seats.length).toBeGreaterThan(0);
    expect(starts.assigned).toBe(starts.seats.length);
    expect(starts.unseatedCount).toBe(0);
    expect(
      naturalWonderPlacement.summary.placedCount + naturalWonderPlacement.summary.rejectedCount
    ).toBe(naturalWonderPlacement.summary.plannedCount);
    for (const outcome of naturalWonderPlacement.outcomes) {
      if (outcome.status === "placed") {
        expect(adapter.getFeatureType(outcome.x, outcome.y)).toBe(outcome.featureType);
      }
    }
    expect(resourcePlacement.summary.plannedCount).toBe(resourcePlacement.outcomes.length);
    expect(resourcePlacement.summary.placedCount + resourcePlacement.summary.rejectedCount).toBe(
      resourcePlacement.summary.plannedCount
    );
    for (const outcome of resourcePlacement.outcomes) {
      if (outcome.status === "placed") {
        expect(adapter.getResourceType(outcome.x, outcome.y)).toBe(outcome.resourceType);
      }
    }
    expect(adapter.lookupMapInfo(preset.id)).toEqual(preset.mapInfo);
    expect(context.setup.latitudeBounds).toEqual(standardMapConfig.latitudeBounds);
  }, 30_000);

  it("keeps physical setup fixed while gameplay resource selection follows the game seed", () => {
    const alternateGameSeed =
      TEST_GAME_SEED === 2_147_483_647 ? TEST_GAME_SEED - 1 : TEST_GAME_SEED + 1;
    const baseline = runStandardRecipeTestMap({
      mapSeed: TEST_MAP_SEED,
      gameSeed: TEST_GAME_SEED,
    });
    const alternate = runStandardRecipeTestMap({
      mapSeed: TEST_MAP_SEED,
      gameSeed: alternateGameSeed,
    });
    const baselinePlan = readArtifact(baseline.context, resourceSiteArtifacts.resourcePlan);
    const alternatePlan = readArtifact(alternate.context, resourceSiteArtifacts.resourcePlan);
    const baselineAdjusted = readArtifact(
      baseline.context,
      resourceSupportArtifacts.resourcePlanAdjusted
    );
    const alternateAdjusted = readArtifact(
      alternate.context,
      resourceSupportArtifacts.resourcePlanAdjusted
    );

    expect(baseline.context.setup.mapSeed).toBe(TEST_MAP_SEED);
    expect(alternate.context.setup.mapSeed).toBe(TEST_MAP_SEED);
    expect(alternate.context.setup.dimensions).toEqual(baseline.context.setup.dimensions);
    expect(alternate.context.setup.latitudeBounds).toEqual(baseline.context.setup.latitudeBounds);
    expect(baselinePlan.seed).toBe(deriveStepSeed(TEST_GAME_SEED, "resources:selectResourceSites"));
    expect(alternatePlan.seed).toBe(
      deriveStepSeed(alternateGameSeed, "resources:selectResourceSites")
    );
    expect(alternatePlan.intents).not.toEqual(baselinePlan.intents);
    expect(baselineAdjusted.seed).toBe(
      deriveStepSeed(TEST_GAME_SEED, "resources:adjustResourceSupport")
    );
    expect(alternateAdjusted.seed).toBe(
      deriveStepSeed(alternateGameSeed, "resources:adjustResourceSupport")
    );
  }, 30_000);

  it("uses the same official resource policy for preset and custom maps with identical dimensions", () => {
    const tinyPreset = getCiv7StandardMapSizePreset("MAPSIZE_TINY");
    const official = runStandardRecipeTestMap({ presetId: tinyPreset.id });
    const custom = runStandardRecipeTestMap({ presetId: tinyPreset.id, mapInfo: {} });
    const officialDemand = readArtifact(
      official.context,
      resourceDemandArtifacts.resourceDemandPlan
    );
    const customDemand = readArtifact(custom.context, resourceDemandArtifacts.resourceDemandPlan);

    expect(custom.context.setup.dimensions).toEqual(official.context.setup.dimensions);
    expect(customDemand).toEqual(officialDemand);
  }, 30_000);

  it("forwards the admitted alive-major roster count rather than preset capacity or player ids", () => {
    const aliveMajorPlayerIds = [2, 17, 41];
    const result = runStandardRecipeTestMap({ presetId: "MAPSIZE_TINY", aliveMajorPlayerIds });
    const demand = readArtifact(result.context, resourceDemandArtifacts.resourceDemandPlan);
    expect(result.preset.mapInfo.PlayersLandmass1 + result.preset.mapInfo.PlayersLandmass2).toBe(4);
    expect(demand.aliveMajorPlayerCount).toBe(3);
    const candidates = [
      ...demand.candidates.admitted,
      ...demand.candidates.excluded.noLegalSites,
      ...demand.candidates.excluded.ageDeferred,
      ...demand.candidates.excluded.expectationBlocked,
    ];
    expect(
      candidates.find((row) => row.source.resourceType === "RESOURCE_FISH")?.source.expectedCountRange
    ).toEqual({
      baseline: "alive-major-player-supply",
      min: 6,
      target: 9,
      max: 12,
      evidence: "authored-gameplay",
    });
    expect(
      candidates.find((row) => row.source.resourceType === "RESOURCE_CRABS")?.source.expectedCountRange
    ).toEqual({
      baseline: "alive-major-player-supply",
      min: 2,
      target: 3,
      max: 5,
      evidence: "authored-gameplay",
    });
  }, 30_000);
});
