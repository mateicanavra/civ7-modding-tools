import { describe, expect, it } from "bun:test";
import { createMockAdapter } from "@civ7/adapter/testing";
import { admitMapSetup, createMapContext } from "@swooper/mapgen-core";
import { readArtifact } from "@swooper/mapgen-core/authoring";
import {
  buildStepTestDependencies,
  publishTestArtifact,
  withMapContextExecutionForTest,
} from "@swooper/mapgen-core/testing";
import { artifacts as biomeArtifacts } from "../../../../../../../../src/domain/ecology/modules/biomes/artifacts/index.js";
import { artifacts as featureArtifacts } from "../../../../../../../../src/domain/ecology/modules/features/artifacts/index.js";
import { artifacts as pedologyArtifacts } from "../../../../../../../../src/domain/ecology/modules/pedology/artifacts/index.js";
import ecology from "../../../../../../../../src/domain/ecology/router.js";
import { artifacts as climateArtifacts } from "../../../../../../../../src/domain/hydrology/modules/climate/artifacts/index.js";
import { artifacts as hydrographyArtifacts } from "../../../../../../../../src/domain/hydrology/modules/hydrography/artifacts/index.js";
import { artifacts as landformsArtifacts } from "../../../../../../../../src/domain/morphology/modules/landforms/artifacts/index.js";
import { artifacts as morphologyErosionArtifacts } from "../../../../../../../../src/domain/morphology/modules/erosion/artifacts/index.js";
import { artifacts as shelfArtifacts } from "../../../../../../../../src/domain/morphology/modules/shelf/artifacts/index.js";
import { artifacts as coastsArtifacts } from "../../../../../../../../src/domain/morphology/modules/coasts/artifacts/index.js";
import { ScoreLayersStep } from "../../../../../../../../src/recipes/standard/stages/ecology/features/steps/score-layers/step.js";
import { TEST_MAP_SEED } from "../../../../../../../setup.js";
import { createSurfaceWaterFixture } from "../../../../morphology/features/fixtures/surface-water.js";

const features = ecology.features.ops;
const config = {
  vegetationSubstrate: features.computeVegetationSubstrate.defaultConfig,
  featureSubstrate: features.computeFeatureSubstrate.defaultConfig,
  scoreForest: features.scoreVegetationForest.defaultConfig,
  scoreRainforest: features.scoreVegetationRainforest.defaultConfig,
  scoreTaiga: features.scoreVegetationTaiga.defaultConfig,
  scoreSavannaWoodland: features.scoreVegetationSavannaWoodland.defaultConfig,
  scoreSagebrushSteppe: features.scoreVegetationSagebrushSteppe.defaultConfig,
  scoreWetMarsh: features.scoreWetMarsh.defaultConfig,
  scoreWetTundraBog: features.scoreWetTundraBog.defaultConfig,
  scoreWetMangrove: features.scoreWetMangrove.defaultConfig,
  scoreWetOasis: features.scoreWetOasis.defaultConfig,
  scoreWetWateringHole: features.scoreWetWateringHole.defaultConfig,
  scoreReef: features.scoreReef.defaultConfig,
  scoreColdReef: features.scoreColdReef.defaultConfig,
  scoreReefAtoll: features.scoreReefAtoll.defaultConfig,
  scoreReefLotus: features.scoreReefLotus.defaultConfig,
  scoreIce: features.scoreIce.defaultConfig,
  scoreFloodplains: features.scoreFloodplains.defaultConfig,
};

describe("ecology-features score-layers step", () => {
  for (const initiallyWet of [false, true]) {
  for (const cold of [false, true]) {
  it(`publishes separate marine ice, Lotus, and terrestrial evidence: initiallyWet=${initiallyWet}, cold=${cold}`, () => {
    const width = 8;
    const height = 1;
    const size = width * height;
    const fixture = createSurfaceWaterFixture(width, height);
    const { topography, lakePlan, hydrography, wetCell, dryCell } = fixture;
    if (initiallyWet) {
      topography.landMask[wetCell] = 0;
      topography.landMask[dryCell] = 0;
    }
    lakePlan.waterSurface[wetCell] = 800.25;
    for (const body of lakePlan.bodies) body.level = 800.25;
    for (const pool of lakePlan.pools) pool.level = 800.25;
    for (const component of lakePlan.components) component.level = 800.25;
    topography.bathymetry[0] = -10;
    const before = structuredClone(fixture);
    const surfaceTemperatureC = new Float32Array(size).fill(32);
    if (cold) {
      surfaceTemperatureC[0] = surfaceTemperatureC[wetCell] = surfaceTemperatureC[dryCell] = -10;
    }
    const beforeTemperature = surfaceTemperatureC.slice();
    const shelfMask = new Uint8Array(size);
    const coastalWater = new Uint8Array(size);
    shelfMask[0] = coastalWater[0] = 1;
    const distanceToCoast = new Uint16Array(size).fill(65535);
    distanceToCoast[0] = 0;
    const setup = admitMapSetup({
      mapSeed: TEST_MAP_SEED,
      dimensions: { width, height },
      latitudeBounds: { topLatitude: 1, bottomLatitude: -1 },
    });
    const context = createMapContext({ setup, adapter: createMockAdapter({ width, height }) });
    let lotusCalls = 0;
    let iceCalls = 0;
    let featureSubstrateCalls = 0;
    let mangroveCalls = 0;
    let vegetationSubstrateOutput: ReturnType<typeof features.computeVegetationSubstrate.run> | undefined;
    let featureSubstrateOutput: ReturnType<typeof features.computeFeatureSubstrate.run> | undefined;
    const effectiveMoisture = new Float32Array(size).fill(120);
    const localSurfaceWaterOpportunity = new Float32Array(size).fill(280);
    const pet = new Float32Array(size).fill(80);
    const plantEffectiveMoisture = new Float32Array(size).fill(400);
    const aridityIndex = new Float32Array(size).fill(0.4);
    const plantWaterStress = new Float32Array(size).fill(0.1);
    const substrateFields = () => {
      if (!vegetationSubstrateOutput) throw new Error("Substrate must precede scorers.");
      return vegetationSubstrateOutput;
    };

    withMapContextExecutionForTest(context, (stepContext) => {
      publishTestArtifact(stepContext, morphologyErosionArtifacts.topography, topography);
      publishTestArtifact(stepContext, hydrographyArtifacts.lakePlan, lakePlan);
      publishTestArtifact(stepContext, hydrographyArtifacts.hydrography, hydrography);
      publishTestArtifact(stepContext, hydrographyArtifacts.projectedRivers, {
        model: "certified-sill-spill", width, height,
        riverMask: new Uint8Array(size),
        nativeMinorRiverMask: new Uint8Array(size),
        plannedMinorRiverMask: new Uint8Array(size),
        plannedMajorRiverMask: new Uint8Array(size),
        plannedMinorRiverTileCount: 0, plannedMajorRiverTileCount: 0,
        authoredSourceCount: 0, writes: [], wetTransitionWrites: [], wetTransitionDispositions: [],
      });
      publishTestArtifact(stepContext, biomeArtifacts.biomeClassification, {
        width, height,
        biomeIndex: new Uint8Array(size),
        vegetationDensity: new Float32Array(size).fill(0.4),
        treeLine01: new Float32Array(size),
      });
      publishTestArtifact(stepContext, pedologyArtifacts.pedology, {
        width, height,
        soilType: new Uint8Array(size),
        fertility: new Float32Array(size).fill(0.5),
      });
      publishTestArtifact(stepContext, climateArtifacts.climateIndices, {
        localSurfaceWaterOpportunity,
        effectiveMoisture,
        plantEffectiveMoisture,
        surfaceTemperatureC,
        // Constant synthetic thermal profiles per cell.
        coldestMonthMeanSurfaceTemperatureC: surfaceTemperatureC.slice(),
        aridityIndex,
        plantWaterStress,
        freezeIndex: new Float32Array(size),
        pet,
      });
      publishTestArtifact(stepContext, shelfArtifacts.shelf, {
        shelfMask, coastalWater, distanceToCoast, coastalLand: new Uint8Array(size),
      });
      publishTestArtifact(stepContext, coastsArtifacts.resolvedCoastline, {
        coastalWater, distanceToCoast, coastalLand: new Uint8Array(size),
      });
      publishTestArtifact(stepContext, landformsArtifacts.mountains, {
        mountainMask: new Uint8Array(size), mountainRegionMask: new Uint8Array(size),
        mountainRegionIdByTile: new Int32Array(size).fill(-1), hillMask: new Uint8Array(size),
        foothillMask: new Uint8Array(size), roughLandMask: new Uint8Array(size),
        orogenyPotential: new Uint8Array(size), fracturePotential: new Uint8Array(size),
        roughnessPotential: new Uint8Array(size),
      });
      publishTestArtifact(stepContext, landformsArtifacts.volcanoes, {
        volcanoMask: new Uint8Array(size), volcanoes: [],
      });

      const ops = features.bind(ScoreLayersStep.contract.ops!);
      const scoreReefLotus: typeof ops.scoreReefLotus = (input, operationConfig) => {
        lotusCalls++;
        expect(input.landMask).toBe(hydrography.exposedLandMask);
        expect(input.lakeMask).toBe(lakePlan.lakeMask);
        expect(input.surfaceTemperature).toBe(surfaceTemperatureC);
        expect(input.landMask[wetCell]).toBe(0);
        expect(input.landMask[dryCell]).toBe(1);
        expect(shelfMask[wetCell]).toBe(0);
        expect(coastalWater[wetCell]).toBe(0);
        expect(input.elevation).toBe(topography.elevation);
        expect(input.bodyId).toBe(lakePlan.bodyId);
        expect(input.waterSurface).toBe(lakePlan.waterSurface);
        expect(input.waterSurface[wetCell]).toBe(800.25);
        return ops.scoreReefLotus(input, operationConfig);
      };
      const vegetationSubstrate: typeof ops.vegetationSubstrate = (input, operationConfig) => {
        expect(input.landMask).toBe(hydrography.exposedLandMask);
        expect(input.landMask[dryCell]).toBe(1);
        expect(input.landMask[wetCell]).toBe(0);
        expect(input.effectiveMoisture).toBe(effectiveMoisture);
        expect(input.plantEffectiveMoisture).toBe(plantEffectiveMoisture);
        expect(input.aridityIndex).toBe(aridityIndex);
        expect(input.plantWaterStress).toBe(plantWaterStress);
        vegetationSubstrateOutput = ops.vegetationSubstrate(input, operationConfig);
        expect(vegetationSubstrateOutput.plantWater01[dryCell]).toBeGreaterThan(vegetationSubstrateOutput.atmosphericWater01[dryCell]!);
        expect(vegetationSubstrateOutput.plantWaterStress01[dryCell]).toBeLessThan(vegetationSubstrateOutput.climaticAridity01[dryCell]!);
        return vegetationSubstrateOutput;
      };
      const scoreForest: typeof ops.scoreForest = (input, operationConfig) => {
        expect(input.fertility01).toBe(substrateFields().fertility01);
        expect(input.plantWater01).toBe(substrateFields().plantWater01);
        expect(input.plantWaterStress01).toBe(substrateFields().plantWaterStress01);
        return ops.scoreForest(input, operationConfig);
      };
      const scoreRainforest: typeof ops.scoreRainforest = (input, operationConfig) => {
        expect(input.fertility01).toBe(substrateFields().fertility01);
        expect(input.plantWater01).toBe(substrateFields().plantWater01);
        expect(input.plantWaterStress01).toBe(substrateFields().plantWaterStress01);
        return ops.scoreRainforest(input, operationConfig);
      };
      const scoreTaiga: typeof ops.scoreTaiga = (input, operationConfig) => {
        expect(input.fertility01).toBe(substrateFields().fertility01);
        expect(input.atmosphericWater01).toBe(substrateFields().atmosphericWater01);
        expect(input.plantWaterStress01).toBe(substrateFields().plantWaterStress01);
        return ops.scoreTaiga(input, operationConfig);
      };
      const scoreSavannaWoodland: typeof ops.scoreSavannaWoodland = (input, operationConfig) => {
        expect(input.fertility01).toBe(substrateFields().fertility01);
        expect(input.plantWater01).toBe(substrateFields().plantWater01);
        expect(input.climaticAridity01).toBe(substrateFields().climaticAridity01);
        return ops.scoreSavannaWoodland(input, operationConfig);
      };
      const scoreSagebrushSteppe: typeof ops.scoreSagebrushSteppe = (input, operationConfig) => {
        expect(input.fertility01).toBe(substrateFields().fertility01);
        expect(input.atmosphericWater01).toBe(substrateFields().atmosphericWater01);
        expect(input.climaticAridity01).toBe(substrateFields().climaticAridity01);
        return ops.scoreSagebrushSteppe(input, operationConfig);
      };
      const scoreWetMarsh: typeof ops.scoreWetMarsh = (input, operationConfig) => {
        expect(input.fertility01).toBe(substrateFields().fertility01);
        expect(input.water01).toBe(substrateFields().atmosphericWater01);
        return ops.scoreWetMarsh(input, operationConfig);
      };
      const scoreWetTundraBog: typeof ops.scoreWetTundraBog = (input, operationConfig) => {
        expect(Object.keys(input).sort()).toEqual([
          "freezeIndex", "height", "hydromorphicMask", "landMask", "surfaceTemperature", "water01", "width",
        ]);
        expect(input.landMask).toBe(hydrography.exposedLandMask);
        expect(input.water01).toBe(substrateFields().atmosphericWater01);
        expect(input.water01).not.toBe(substrateFields().plantWater01);
        expect(input.surfaceTemperature).toBe(surfaceTemperatureC);
        return ops.scoreWetTundraBog(input, operationConfig);
      };
      const scoreWetMangrove: typeof ops.scoreWetMangrove = (input, operationConfig) => {
        mangroveCalls++;
        expect(Object.keys(input).sort()).toEqual([
          "aridityIndex", "height", "intertidalCoastMask", "landMask", "surfaceTemperature", "width",
        ]);
        expect(input.landMask).toBe(hydrography.exposedLandMask);
        expect(input.surfaceTemperature).toBe(surfaceTemperatureC);
        expect(input.aridityIndex).toBe(aridityIndex);
        expect(featureSubstrateOutput).toBeDefined();
        expect(input.intertidalCoastMask).toBe(featureSubstrateOutput!.intertidalCoastMask);
        return ops.scoreWetMangrove(input, operationConfig);
      };
      const scoreWetOasis: typeof ops.scoreWetOasis = (input, operationConfig) => {
        expect(input.localSurfaceWaterOpportunity).toBe(localSurfaceWaterOpportunity);
        expect(input.pet).toBe(pet);
        expect(input.aridityIndex).toBe(aridityIndex);
        return ops.scoreWetOasis(input, operationConfig);
      };
      const scoreWetWateringHole: typeof ops.scoreWetWateringHole = (input, operationConfig) => {
        expect(input.localSurfaceWaterOpportunity).toBe(localSurfaceWaterOpportunity);
        expect(input.pet).toBe(pet);
        expect(input.aridityIndex).toBe(aridityIndex);
        return ops.scoreWetWateringHole(input, operationConfig);
      };
      const featureSubstrate: typeof ops.featureSubstrate = (input, operationConfig) => {
        featureSubstrateCalls++;
        expect(input.landMask).toBe(hydrography.exposedLandMask);
        expect(input.externalWaterMask).toBe(topography.externalWaterMask);
        expect(input.externalWaterMask[0]).toBe(1);
        expect(input.externalWaterMask[wetCell]).toBe(0);
        featureSubstrateOutput = ops.featureSubstrate(input, operationConfig);
        return featureSubstrateOutput;
      };
      const scoreIce: typeof ops.scoreIce = (input, operationConfig) => {
        iceCalls++;
        expect(Object.keys(input).sort()).toEqual([
          "externalWaterMask", "height", "surfaceTemperature", "width",
        ]);
        expect(input.externalWaterMask).toBe(topography.externalWaterMask);
        expect(input.surfaceTemperature).toBe(surfaceTemperatureC);
        expect(input.externalWaterMask[0]).toBe(1);
        expect(input.externalWaterMask[wetCell]).toBe(0);
        expect(input.externalWaterMask[dryCell]).toBe(0);
        return ops.scoreIce(input, operationConfig);
      };
      ScoreLayersStep.run(stepContext, config, {
        ...ops,
        scoreReefLotus,
        vegetationSubstrate,
        featureSubstrate,
        scoreIce,
        scoreForest,
        scoreRainforest,
        scoreTaiga,
        scoreSavannaWoodland,
        scoreSagebrushSteppe,
        scoreWetMarsh,
        scoreWetTundraBog,
        scoreWetMangrove,
        scoreWetOasis,
        scoreWetWateringHole,
      },
        buildStepTestDependencies(ScoreLayersStep, stepContext));
    });

    const suitability = readArtifact(context, featureArtifacts.featureSuitability);
    expect(lotusCalls).toBe(1);
    expect(iceCalls).toBe(1);
    expect(featureSubstrateCalls).toBe(1);
    expect(mangroveCalls).toBe(1);
    expect(suitability.layers.ice[0]).toBe(cold ? 1 : 0);
    expect(suitability.layers.ice.every((score, cell) => score === 0 || topography.externalWaterMask[cell] === 1)).toBe(true);
    expect(suitability.layers.ice[wetCell]).toBe(0);
    expect(suitability.layers.ice[dryCell]).toBe(0);
    expect(suitability.layers.lotus[wetCell]).toBe(
      cold ? 0 : Math.fround(1 - 0.25 / 40)
    );
    expect(suitability.layers.lotus.every((score, cell) => score === 0 || lakePlan.lakeMask[cell] === 1)).toBe(true);
    if (cold) expect(suitability.layers.reef[0]).toBe(0);
    else expect(suitability.layers.reef[0]).toBeGreaterThan(0);
    for (const feature of ["reef", "cold-reef", "atoll"] satisfies (keyof typeof suitability.layers)[]) {
      expect(suitability.layers[feature][wetCell]).toBe(0);
    }
    expect(fixture).toEqual(before);
    expect(surfaceTemperatureC).toEqual(beforeTemperature);
  });
  }
  }
});
