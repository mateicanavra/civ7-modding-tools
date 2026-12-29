import { describe, expect, it } from "bun:test";
import { createMockAdapter } from "@civ7/adapter/testing";
import { admitMapSetup, createMapContext } from "@swooper/mapgen-core";
import { readArtifact } from "@swooper/mapgen-core/authoring";
import {
  buildStepTestDependencies,
  publishTestArtifact,
  withMapContextExecutionForTest,
} from "@swooper/mapgen-core/testing";
import { artifacts as climateArtifacts } from "../../../../../../../../../src/domain/hydrology/modules/climate/artifacts/index.js";
import { artifacts as hydrographyArtifacts } from "../../../../../../../../../src/domain/hydrology/modules/hydrography/artifacts/index.js";
import hydrology from "../../../../../../../../../src/domain/hydrology/router.js";
import { artifacts as morphologyErosionArtifacts } from "../../../../../../../../../src/domain/morphology/modules/erosion/artifacts/index.js";
import standardRecipe from "../../../../../../../../../src/recipes/standard/recipe.js";
import { ClimateRefineStep } from "../../../../../../../../../src/recipes/standard/stages/hydrology/climate/refine/steps/climate-refine/step.js";
import { TEST_MAP_SEED, TEST_MAP_SIZE } from "../../../../../../../../setup.js";
import { createEmptyWaterFixture } from "../../../../../morphology/features/fixtures/surface-water.js";
import {
  createStandardRecipeTestConfig,
  createStandardRecipeTestInitialSetup,
  standardMapConfig,
} from "../../../../../../fixtures/standard-recipe.js";

describe("hydrology climate-refine demand ownership", () => {
  for (const { cryosphere, iterations } of [
    { cryosphere: "off", iterations: 3 },
    { cryosphere: "on", iterations: 0 },
    { cryosphere: "on", iterations: 3 },
  ] as const) {
    it(`preserves atmospheric and thermal ownership with cryosphere ${cryosphere}, ${iterations} albedo iterations, and forwarded demand calibration`, () => {
      const { width, height } = TEST_MAP_SIZE.dimensions;
      const size = width * height;
      const setup = admitMapSetup({
        mapSeed: TEST_MAP_SEED,
        dimensions: { width, height },
        latitudeBounds: standardMapConfig.latitudeBounds,
      });
      const context = createMapContext({ setup, adapter: createMockAdapter({ width, height }) });
      const authored = createStandardRecipeTestConfig();
      authored["hydrology-climate-refine"].knobs.cryosphere = cryosphere;
      authored["hydrology-climate-refine"]["climate-refine"].applyAlbedoFeedback.config.iterations = iterations;
      const config = standardRecipe.compileConfig(createStandardRecipeTestInitialSetup(), authored)[
        "hydrology-climate-refine"
      ]["climate-refine"];
      const landMask = new Uint8Array(size).fill(1);
      landMask[0] = 0;
      const externalWaterMask = new Uint8Array(size);
      externalWaterMask[0] = 1;
      const elevation = new Int16Array(size);
      const baselineTemperature = new Float32Array(size).fill(20);
      baselineTemperature[0] = -10;
      baselineTemperature[1] = -15;
      baselineTemperature[2] = 0;
      // Hand-authored seasonal scalar, distinct from the annual albedo input.
      const baselineColdMonthMean = Float32Array.from(baselineTemperature, value => value - 3);
      baselineColdMonthMean[4] = 19;
      const beforeColdMonthMean = baselineColdMonthMean.slice();
      const beforeTemperature = baselineTemperature.slice();
      let refinedTemperature: Float32Array = new Float32Array(size);
      const surfaceWetness = new Float32Array(size).fill(100 / 255);
      const precipitation = new Float32Array(size).fill(40);
      precipitation[1] = 40.125;
      precipitation[4] = 600.75;
      precipitation[0] = 179;
      surfaceWetness[0] = 240 / 255;
      precipitation[2] = 0;
      surfaceWetness[2] = 1;
      precipitation[3] = 200;
      surfaceWetness[3] = 0;
      const rainfallCodec = Uint8Array.from(precipitation, value => Math.max(0, Math.min(200, Math.round(value))));
      const baselineDemand = new Float32Array(size).fill(999);
      const beforePrecipitation = precipitation.slice();
      const beforeSurfaceWetness = surfaceWetness.slice();
      const beforeRainfallCodec = rainfallCodec.slice();
      const beforeDemand = baselineDemand.slice();
      const parameters = {
        tMinC: -10,
        tMaxC: 21,
        petBase: 43,
        petTemperatureWeight: 123,
        humidityDampening: 0.3,
      };
      let demandCalls = 0;
      let computedPet: readonly number[] = [];
      let computedOpportunity: Float32Array = new Float32Array(size);

      withMapContextExecutionForTest(context, (stepContext) => {
        const dependencies = buildStepTestDependencies(ClimateRefineStep, stepContext);
        publishTestArtifact(stepContext, morphologyErosionArtifacts.topography, {
          elevation,
          seaLevel: 0,
          landMask,
          externalWaterMask,
          bathymetry: new Int16Array(size),
        });
        publishTestArtifact(stepContext, climateArtifacts.baselineClimateField, {
          precipitation,
          surfaceWetness,
          rainfallCodec,
          potentialDemand: baselineDemand,
          demandParameters: parameters,
        });
        publishTestArtifact(stepContext, climateArtifacts.thermalField, {
          surfaceTemperatureC: baselineTemperature,
          coldestMonthMeanSurfaceTemperatureC: baselineColdMonthMean,
        });
        publishTestArtifact(stepContext, climateArtifacts.windField, {
          windU: new Int8Array(size),
          windV: new Int8Array(size),
        });
        const lakeMask = new Uint8Array(size);
        lakeMask[3] = 1;
        const waterFixture = createEmptyWaterFixture(width, height, lakeMask);
        waterFixture.hydrography.exposedLandMask[0] = 0;
        waterFixture.hydrography.riverClass[1] = 1;
        waterFixture.hydrography.riverClass[2] = 2;
        waterFixture.hydrography.flowDir[1] = 0;
        waterFixture.hydrography.flowDir[2] = 1;
        expect(landMask[3]).toBe(1);
        expect(waterFixture.lakePlan.lakeMask[3]).toBe(1);
        publishTestArtifact(stepContext, hydrographyArtifacts.hydrography, waterFixture.hydrography);
        publishTestArtifact(
          stepContext,
          hydrographyArtifacts.lakePlan,
          waterFixture.lakePlan
        );
        const result = ClimateRefineStep.run(
          stepContext,
          config,
          {
            applyAlbedoFeedback: (
              ...[input, albedoConfig]: Parameters<
                typeof hydrology.cryosphere.ops.applyAlbedoFeedback.run
              >
            ) => {
              expect(input.surfaceTemperatureC).toBe(baselineTemperature);
              expect(input.landMask).toBe(landMask);
              expect(input.precipitation).toBe(precipitation);
              const output = hydrology.cryosphere.ops.applyAlbedoFeedback.run(input, albedoConfig);
              refinedTemperature = output.surfaceTemperatureC;
              return output;
            },
            computeCryosphereState: (
              ...[input, cryosphereConfig]: Parameters<
                typeof hydrology.cryosphere.ops.computeCryosphereState.run
              >
            ) => {
              expect(input.landMask).toBe(landMask);
              expect(input.precipitation).toBe(precipitation);
              expect(input.surfaceTemperatureC).toBe(refinedTemperature);
              return hydrology.cryosphere.ops.computeCryosphereState.run(input, cryosphereConfig);
            },
            computePotentialDemand: (
              input: Parameters<typeof hydrology.climate.ops.computePotentialDemand.run>[0],
              demandConfig: typeof hydrology.climate.ops.computePotentialDemand.defaultConfig
            ) => {
              demandCalls++;
              expect(Object.hasOwn(input, "landMask")).toBe(false);
              expect(input.surfaceTemperatureC).toBe(refinedTemperature);
              expect(input.surfaceWetness).toBe(surfaceWetness);
              expect(input.parameters).toEqual(parameters);
              const output = hydrology.climate.ops.computePotentialDemand.run(input, demandConfig);
              computedPet = output.pet;
              return output;
            },
            computeLandWaterBudget: (
              input: Parameters<typeof hydrology.climate.ops.computeLandWaterBudget.run>[0],
              budgetConfig: typeof hydrology.climate.ops.computeLandWaterBudget.defaultConfig
            ) => {
              expect(input.pet).toBe(computedPet);
              expect(input.precipitation).toBe(precipitation);
              expect(input.surfaceWetness).toBe(surfaceWetness);
              expect(input.landMask).toBe(waterFixture.hydrography.exposedLandMask);
              expect(input.elevation).toBe(elevation);
              expect(input.externalWaterMask).toBe(externalWaterMask);
              expect(input.discharge).toBe(waterFixture.hydrography.discharge);
              expect(input.runoff).toBe(waterFixture.hydrography.runoff);
              expect(input.componentId).toBe(waterFixture.lakePlan.componentId);
              expect(input.bodies).toBe(waterFixture.lakePlan.bodies);
              expect(Object.hasOwn(input, "riverClass")).toBe(false);
              const output = hydrology.climate.ops.computeLandWaterBudget.run(input, budgetConfig);
              computedOpportunity = output.localSurfaceWaterOpportunity;
              return output;
            },
            computeClimateDiagnostics: (
              ...[input, diagnosticConfig]: Parameters<
                typeof hydrology.climate.ops.computeClimateDiagnostics.run
              >
            ) => {
              expect(input.precipitation).toBe(precipitation);
              expect(input.landMask).toBe(waterFixture.hydrography.exposedLandMask);
              return hydrology.climate.ops.computeClimateDiagnostics.run(input, diagnosticConfig);
            },
          },
          dependencies
        );
        if (result instanceof Promise) throw new Error("Refinement must be synchronous.");
      });

      expect(demandCalls).toBe(1);
      const finalClimate = readArtifact(context, climateArtifacts.climateField);
      expect(finalClimate.precipitation).toEqual(beforePrecipitation);
      expect(finalClimate.surfaceWetness).toEqual(beforeSurfaceWetness);
      expect(finalClimate.precipitation).not.toBe(precipitation);
      expect(finalClimate.surfaceWetness).not.toBe(surfaceWetness);
      expect(finalClimate.precipitation).toBeInstanceOf(Float32Array);
      expect(finalClimate.surfaceWetness).toBeInstanceOf(Float32Array);
      expect(finalClimate.rainfallCodec).toEqual(beforeRainfallCodec);
      expect(finalClimate.rainfallCodec).not.toBe(rainfallCodec);
      expect(precipitation).toEqual(beforePrecipitation);
      expect(surfaceWetness).toEqual(beforeSurfaceWetness);
      expect(rainfallCodec).toEqual(beforeRainfallCodec);
      expect(baselineDemand).toEqual(beforeDemand);
      const indices = readArtifact(context, climateArtifacts.climateIndices);
      expect(indices.coldestMonthMeanSurfaceTemperatureC).not.toBe(baselineColdMonthMean);
      expect(indices.coldestMonthMeanSurfaceTemperatureC).toEqual(beforeColdMonthMean);
      expect(baselineColdMonthMean).toEqual(beforeColdMonthMean);
      expect(indices.localSurfaceWaterOpportunity).toBe(computedOpportunity);
      expect(indices.localSurfaceWaterOpportunity).toEqual(new Float32Array(size));
      const surfaceTemperature = indices.surfaceTemperatureC;
      const expected = hydrology.climate.ops.computePotentialDemand.run(
        {
          width,
          height,
          surfaceTemperatureC: refinedTemperature,
          surfaceWetness,
          parameters,
        },
        hydrology.climate.ops.computePotentialDemand.defaultConfig
      );
      expect(computedPet).toEqual(expected.pet);
      expect(computedPet[0]).toBeGreaterThan(0);
      const expectedTerrestrialPet = Float32Array.from(expected.pet);
      expectedTerrestrialPet[0] = 0;
      expectedTerrestrialPet[3] = 0;
      expect(indices.pet).toEqual(expectedTerrestrialPet);
      expect(indices.pet[0]).toBe(0);
      expect(indices.effectiveMoisture[0]).toBe(0);
      expect(indices.aridityIndex[0]).toBe(0);
      expect(indices.pet[3]).toBe(0);
      expect(indices.effectiveMoisture[3]).toBe(0);
      expect(indices.aridityIndex[3]).toBe(0);
      expect(indices.effectiveMoisture[1]).toBe(75.125);
      expect(indices.aridityIndex[1]).toBe(Math.fround(expected.pet[1]! / (expected.pet[1]! + 41.125)));
      expect(indices.effectiveMoisture[2]).toBe(Math.fround(0.35 * 255));
      expect(indices.aridityIndex[2]).toBe(Math.fround(expected.pet[2]! / (expected.pet[2]! + 1)));
      expect(indices.plantEffectiveMoisture).toEqual(indices.effectiveMoisture);
      expect(indices.plantWaterStress).toEqual(indices.aridityIndex);
      expect(surfaceTemperature).toBe(refinedTemperature);
      expect(baselineTemperature).toEqual(beforeTemperature);
      expect(surfaceTemperature).toEqual(
        hydrology.cryosphere.ops.applyAlbedoFeedback.run(
          {
            width,
            height,
            landMask,
            precipitation,
            surfaceTemperatureC: beforeTemperature,
          },
          config.applyAlbedoFeedback
        ).surfaceTemperatureC
      );
      if (cryosphere === "off" || iterations === 0) {
        expect(surfaceTemperature).toEqual(baselineTemperature);
        expect(computedPet).toEqual(
          hydrology.climate.ops.computePotentialDemand.run(
            { width, height, surfaceTemperatureC: baselineTemperature, surfaceWetness, parameters },
            config.computePotentialDemand
          ).pet
        );
      } else {
        expect(surfaceTemperature[1]).toBeLessThan(baselineTemperature[1]!);
        expect(indices.coldestMonthMeanSurfaceTemperatureC[1]).toBe(beforeColdMonthMean[1]);
        expect(surfaceTemperature[2]).toBe(baselineTemperature[2]);
        expect(surfaceTemperature[3]).toBe(baselineTemperature[3]);
      }
      // Newly admitted warm seasonal habitat has no annual albedo correction.
      expect(baselineColdMonthMean[4]).toBeGreaterThanOrEqual(18);
      expect(surfaceTemperature[4]).toBe(baselineTemperature[4]);
      // Fixture mutation after evaluation detects shared storage without bypassing readonly artifacts.
      precipitation[1] = 0;
      surfaceWetness[1] = 0;
      rainfallCodec[1] = 0;
      baselineColdMonthMean[4] = 0;
      expect(finalClimate.precipitation).toEqual(beforePrecipitation);
      expect(finalClimate.surfaceWetness).toEqual(beforeSurfaceWetness);
      expect(finalClimate.rainfallCodec).toEqual(beforeRainfallCodec);
      expect(indices.coldestMonthMeanSurfaceTemperatureC).toEqual(beforeColdMonthMean);
    });
  }
});
