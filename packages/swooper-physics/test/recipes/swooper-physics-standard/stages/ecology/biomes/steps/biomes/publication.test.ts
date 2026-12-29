import { describe, expect, it } from "bun:test";
import { createMockAdapter } from "@civ7/adapter/testing";
import { artifacts as biomeArtifacts } from "../../../../../../../../src/domain/ecology/modules/biomes/artifacts/index.js";
import { artifacts as pedologyArtifacts } from "../../../../../../../../src/domain/ecology/modules/pedology/artifacts/index.js";
import ecology from "../../../../../../../../src/domain/ecology/router.js";
import { artifacts as climateArtifacts } from "../../../../../../../../src/domain/hydrology/modules/climate/artifacts/index.js";
import { artifacts as cryosphereArtifacts } from "../../../../../../../../src/domain/hydrology/modules/cryosphere/artifacts/index.js";
import { artifacts as hydrographyArtifacts } from "../../../../../../../../src/domain/hydrology/modules/hydrography/artifacts/index.js";
import { admitMapSetup, createMapContext } from "@swooper/mapgen-core";
import { readArtifact } from "@swooper/mapgen-core/authoring";
import {
  buildStepTestDependencies,
  normalizeOperationSelectionForTest,
  publishTestArtifact,
  runAdmittedOperationForTest,
  withMapContextExecutionForTest,
} from "@swooper/mapgen-core/testing";
import { BiomesStep as biomesStep } from "../../../../../../../../src/recipes/standard/stages/ecology/biomes/steps/biomes/step.js";
import { createEmptyWaterFixture } from "../../../../morphology/features/fixtures/surface-water.js";
import {
  TEST_MAP_LATITUDE_BOUNDS,
  TEST_MAP_SEED,
  TEST_MAP_SIZE,
} from "../../../../../../../setup.js";

describe("biomes step", () => {
  it("publishes classifier-owned biome, vegetation and treeline truth from admitted Hydrology fields", () => {
    const { width, height } = TEST_MAP_SIZE.dimensions;
    const size = width * height;
    const setup = admitMapSetup({
      mapSeed: TEST_MAP_SEED,
      dimensions: TEST_MAP_SIZE.dimensions,
      latitudeBounds: TEST_MAP_LATITUDE_BOUNDS,
    });

    const adapter = createMockAdapter({
      ...TEST_MAP_SIZE.dimensions,
      mapInfo: TEST_MAP_SIZE.mapInfo,
      mapSizeId: TEST_MAP_SIZE.id,
    });
    adapter.fillWater(false);
    const ctx = createMapContext({ setup, adapter });

    const landMask = new Uint8Array(size).fill(1);
    const effectiveMoistureIn = Float32Array.from(
      { length: size },
      (_value, index) => 100 + (index % 3) * 100
    );
    const surfaceTemperatureC = Float32Array.from(
      { length: size },
      (_value, index) => 10 + (index % 3) * 10
    );
    // Explicit seasonal synthetic evidence; not an annual-temperature alias.
    const coldestMonthMeanSurfaceTemperatureC = Float32Array.from(
      { length: size },
      (_value, index) => [4, 14, 22][index % 3]!
    );
    const coldMonthBefore = coldestMonthMeanSurfaceTemperatureC.slice();
    const aridityIndex = Float32Array.from(
      { length: size },
      (_value, index) => 0.1 + (index % 3) * 0.1
    );
    const freezeIndex = Float32Array.from(
      { length: size },
      (_value, index) => 0.9 - (index % 3) * 0.1
    );
    const plantEffectiveMoisture = Float32Array.from(effectiveMoistureIn, (value) => value + 150);
    const plantWaterStress = Float32Array.from(aridityIndex, (value) => value / 2);
    const permafrost01 = Float32Array.from(
      { length: size },
      (_value, index) => [-0.25, 0, 0.1, 0.25, 0.75, 1, 1.25][index % 7]!
    );
    const permafrostBefore = permafrost01.slice();

    withMapContextExecutionForTest(ctx, (stepContext) => {
      publishTestArtifact(stepContext, hydrographyArtifacts.lakePlan,
        createEmptyWaterFixture(width, height).lakePlan);
      publishTestArtifact(stepContext, hydrographyArtifacts.hydrography, {
        ...createEmptyWaterFixture(width, height).hydrography, exposedLandMask: landMask,
      });
      publishTestArtifact(stepContext, cryosphereArtifacts.cryosphere, {
        snowCover: new Uint8Array(size),
        seaIceCover: new Uint8Array(size),
        albedo: new Uint8Array(size),
        groundIce01: new Float32Array(size),
        permafrost01,
        meltPotential01: new Float32Array(size),
      });

      publishTestArtifact(stepContext, climateArtifacts.climateIndices, {
        localSurfaceWaterOpportunity: new Float32Array(size),
        surfaceTemperatureC,
        coldestMonthMeanSurfaceTemperatureC,
        effectiveMoisture: effectiveMoistureIn,
        plantEffectiveMoisture,
        pet: new Float32Array(size),
        aridityIndex,
        plantWaterStress,
        freezeIndex,
      });
      publishTestArtifact(stepContext, pedologyArtifacts.pedology, {
        width,
        height,
        soilType: new Uint8Array(size).fill(0),
        fertility: new Float32Array(size).fill(0.5),
      });

      const classifyConfig = normalizeOperationSelectionForTest(
        ecology.biomes.ops.classifyBiomes,
        ecology.biomes.ops.classifyBiomes.defaultConfig
      );

      const ops = ecology.biomes.ops.bind(biomesStep.contract.ops!);
      biomesStep.run(
        stepContext,
        { classify: classifyConfig },
        {
          ...ops,
          classify: (...[input, config]: Parameters<typeof ops.classify>) => {
            expect(input.surfaceTemperatureC).toBe(surfaceTemperatureC);
            expect(input.coldestMonthMeanSurfaceTemperatureC).toBe(coldestMonthMeanSurfaceTemperatureC);
            return ops.classify(input, config);
          },
        },
        buildStepTestDependencies(biomesStep, stepContext)
      );
    });

    const classification = readArtifact(ctx, biomeArtifacts.biomeClassification);
    const expected = runAdmittedOperationForTest(
      ecology.biomes.ops.classifyBiomes,
      {
        width,
        height,
        landMask,
        effectiveMoisture: effectiveMoistureIn,
        plantEffectiveMoisture,
        surfaceTemperatureC,
        coldestMonthMeanSurfaceTemperatureC,
        aridityIndex,
        plantWaterStress,
        freezeIndex,
        permafrost01,
        soilType: new Uint8Array(size).fill(0),
        fertility: new Float32Array(size).fill(0.5),
      },
      ecology.biomes.ops.classifyBiomes.defaultConfig
    );
    expect(classification.biomeIndex).toEqual(expected.biomeIndex);
    expect(classification.vegetationDensity).toEqual(expected.vegetationDensity);
    expect(classification.treeLine01).toEqual(expected.treeLine01);
    expect(classification.treeLine01).toEqual(
      Float32Array.from(permafrost01, (value) => Math.min(1, Math.max(0, 1 - value)))
    );
    expect(permafrost01).toEqual(permafrostBefore);
    expect(coldestMonthMeanSurfaceTemperatureC).toEqual(coldMonthBefore);
    expect(Array.from(classification.biomeIndex)).not.toContain(255);
    expect(new Set(classification.vegetationDensity).size).toBeGreaterThan(1);
  });

  it("forwards hydrology effectiveMoisture (no local riparian logic)", () => {
    const { width, height } = TEST_MAP_SIZE.dimensions;
    const size = width * height;
    const setup = admitMapSetup({
      mapSeed: TEST_MAP_SEED,
      dimensions: TEST_MAP_SIZE.dimensions,
      latitudeBounds: TEST_MAP_LATITUDE_BOUNDS,
    });

    const classifyConfig = normalizeOperationSelectionForTest(
      ecology.biomes.ops.classifyBiomes,
      ecology.biomes.ops.classifyBiomes.defaultConfig
    );

    const run = (effectiveMoistureIn: Float32Array): ArrayLike<number> => {
      const adapter = createMockAdapter({
        ...TEST_MAP_SIZE.dimensions,
        mapInfo: TEST_MAP_SIZE.mapInfo,
        mapSizeId: TEST_MAP_SIZE.id,
      });
      adapter.fillWater(false);

      const ctx = createMapContext({ setup, adapter });

      const landMask = new Uint8Array(size).fill(1);

      withMapContextExecutionForTest(ctx, (stepContext) => {
        publishTestArtifact(stepContext, hydrographyArtifacts.lakePlan,
          createEmptyWaterFixture(width, height).lakePlan);
        publishTestArtifact(stepContext, hydrographyArtifacts.hydrography, {
        ...createEmptyWaterFixture(width, height).hydrography, exposedLandMask: landMask,
      });
        publishTestArtifact(stepContext, cryosphereArtifacts.cryosphere, {
          snowCover: new Uint8Array(size),
          seaIceCover: new Uint8Array(size),
          albedo: new Uint8Array(size),
          groundIce01: new Float32Array(size),
          permafrost01: new Float32Array(size),
          meltPotential01: new Float32Array(size),
        });
        publishTestArtifact(stepContext, climateArtifacts.climateIndices, {
          localSurfaceWaterOpportunity: new Float32Array(size),
          surfaceTemperatureC: new Float32Array(size).fill(15),
          // Constant synthetic 15 C profile.
          coldestMonthMeanSurfaceTemperatureC: new Float32Array(size).fill(15),
          effectiveMoisture: effectiveMoistureIn,
          plantEffectiveMoisture: effectiveMoistureIn,
          pet: new Float32Array(size),
          aridityIndex: new Float32Array(size).fill(0.2),
          plantWaterStress: new Float32Array(size).fill(0.2),
          freezeIndex: new Float32Array(size).fill(0.05),
        });
        publishTestArtifact(stepContext, pedologyArtifacts.pedology, {
          width,
          height,
          soilType: new Uint8Array(size).fill(0),
          fertility: new Float32Array(size).fill(0.5),
        });

        const ops = ecology.biomes.ops.bind(biomesStep.contract.ops!);
        biomesStep.run(
          stepContext,
          { classify: classifyConfig },
          ops,
          buildStepTestDependencies(biomesStep, stepContext)
        );
      });
      return readArtifact(ctx, biomeArtifacts.biomeClassification).vegetationDensity;
    };

    const baseline = new Float32Array(size).fill(120);
    const boosted = new Float32Array(size).fill(120);
    // Matching no-access plant and atmospheric fields must retain the existing classifier response.
    const center = Math.floor(height / 2) * width + Math.floor(width / 2);
    const adjacent = center + 1;
    boosted[center] += 8;
    boosted[adjacent] += 8;

    const densityBaseline = run(baseline);
    const densityBoosted = run(boosted);

    const far = 0;

    expect(densityBoosted[center]).toBeGreaterThan(densityBaseline[center]!);
    expect(densityBoosted[adjacent]).toBeGreaterThan(densityBaseline[adjacent]!);
    expect(densityBoosted[far]).toBe(densityBaseline[far]);
  });
});
