import { describe, expect, it } from "bun:test";

import standardRecipe from "../../../../../../../../../src/recipes/standard/recipe.js";
import {
  createStandardRecipeTestConfig,
  createStandardRecipeTestInitialSetup,
} from "../../../../../../fixtures/standard-recipe.js";

const setup = createStandardRecipeTestInitialSetup();

function normalizeCryosphere(cryosphere: "off" | "on") {
  const recipeConfig = createStandardRecipeTestConfig();
  const stageConfig = recipeConfig["hydrology-climate-refine"];
  stageConfig.knobs.cryosphere = cryosphere;
  return {
    authored: stageConfig["climate-refine"],
    compiled: standardRecipe.compileConfig(setup, recipeConfig)["hydrology-climate-refine"][
      "climate-refine"
    ],
  };
}

describe("hydrology climate-refine authoring", () => {
  it("keeps the ice-free implementation out of saved settings", () => {
    const recipeConfig = createStandardRecipeTestConfig();
    const climate = recipeConfig["hydrology-climate-refine"]["climate-refine"];
    Object.assign(climate, {
      computeCryosphereState: { strategy: "ice-free", config: { baseAlbedo: 47 } },
    });
    expect(() => standardRecipe.compileConfig(setup, recipeConfig)).toThrow(/computeCryosphereState/);
  });

  it("preserves the authored physical controls when cryosphere remains enabled", () => {
    const { authored, compiled } = normalizeCryosphere("on");
    expect(compiled).toEqual(authored);
    expect(compiled).not.toHaveProperty("refinePrecipitation");
  });

  it("disables feedback and frozen products without changing the other selections", () => {
    const { authored, compiled } = normalizeCryosphere("off");
    expect(compiled.applyAlbedoFeedback.config.iterations).toBe(0);
    expect(compiled.computeCryosphereState).toEqual({
      strategy: "ice-free",
      config: { baseAlbedo: authored.computeCryosphereState.config.baseAlbedo },
    });
    expect(compiled.computePotentialDemand).toEqual(authored.computePotentialDemand);
    expect(compiled.computeLandWaterBudget).toEqual(authored.computeLandWaterBudget);
    expect(compiled.computeClimateDiagnostics).toEqual(authored.computeClimateDiagnostics);
    expect(compiled).not.toHaveProperty("refinePrecipitation");
  });
});
