import { expect, it } from "bun:test";
import { readArtifact } from "@civ7/mapgen-core/authoring";
import { artifacts as climate } from "../../../src/domain/hydrology/modules/climate/artifacts/index.js";
import { artifacts as ice } from "../../../src/domain/hydrology/modules/cryosphere/artifacts/index.js";
import {
  createStandardRecipeTestConfig,
  runStandardRecipeTestMap,
} from "./fixtures/standard-recipe.js";

function runColdMap(cryosphere: "on" | "off") {
  const recipeConfig = createStandardRecipeTestConfig();
  const baseline = recipeConfig["hydrology-climate-baseline"]["climate-baseline"];
  const thermal = baseline.computeThermalState.config;
  thermal.minC = -120;
  thermal.annualOffsetC = -60;
  thermal.lapseRateCPerElevationUnit = -0.5;

  // These thresholds and zero boosts are legal even when cryosphere is enabled.
  // Hold feedback constant so only the knob distinguishes the two runs.
  const stage = recipeConfig["hydrology-climate-refine"];
  stage.knobs.cryosphere = cryosphere;
  const refine = stage["climate-refine"];
  refine.applyAlbedoFeedback.config.iterations = 0;
  const state = refine.computeCryosphereState.config;
  state.landSnowStartC = -60;
  state.landSnowFullC = -80;
  state.seaIceStartC = -60;
  state.seaIceFullC = -80;
  state.freezeIndexStartC = -60;
  state.freezeIndexFullC = -80;
  state.precipitationInfluence = 0;
  state.snowAlbedoBoost = 0;
  state.seaIceAlbedoBoost = 0;
  state.baseAlbedo = 47;

  const { context } = runStandardRecipeTestMap({
    presetId: "MAPSIZE_TINY",
    mapSeed: 1234,
    gameSeed: -1234,
    aliveMajorPlayerIds: [0, 1],
    recipeConfig,
  });
  const { surfaceTemperatureC, freezeIndex } = readArtifact(context, climate.climateIndices);
  const frozen = readArtifact(context, ice.cryosphere);
  expect(surfaceTemperatureC).toContain(-120);
  expect(surfaceTemperatureC).toEqual(
    readArtifact(context, climate.thermalField).surfaceTemperatureC
  );
  expect(frozen.albedo.every((value) => value === 47)).toBe(true);
  return { ...frozen, freezeIndex };
}

it("disables frozen products even below explicitly authored snow and ice thresholds", () => {
  const enabled = runColdMap("on");
  expect(enabled.snowCover).toContain(255);
  expect(enabled.freezeIndex).toContain(1);
  expect(enabled.groundIce01).toContain(1);
  expect(enabled.permafrost01).toContain(1);

  const disabled = runColdMap("off");
  expect({
    freeze: disabled.freezeIndex.filter((value) => value !== 0).length,
    snow: disabled.snowCover.filter((value) => value !== 0).length,
    seaIce: disabled.seaIceCover.filter((value) => value !== 0).length,
    groundIce: disabled.groundIce01.filter((value) => value !== 0).length,
    permafrost: disabled.permafrost01.filter((value) => value !== 0).length,
    melt: disabled.meltPotential01.filter((value) => value !== 0).length,
  }).toEqual({ freeze: 0, snow: 0, seaIce: 0, groundIce: 0, permafrost: 0, melt: 0 });
}, 30_000);
