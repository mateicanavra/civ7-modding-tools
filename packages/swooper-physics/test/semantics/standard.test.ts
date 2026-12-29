import { expect, it } from "bun:test";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import standardRecipe from "@swooper/swooper-physics/standard";
import { admitStandardMapConfig } from "@swooper/swooper-physics/standard/map-config";
import { createStandardRecipeTestInitialSetup } from "../recipes/swooper-physics-standard/fixtures/standard-recipe.js";

it("applies river density once to the shipped Earthlike thresholds without changing the basin model", () => {
  const earthlike = admitStandardMapConfig(
    standardMapConfigs.find(({ id }) => id === "swooper-earthlike")
  );
  const setup = createStandardRecipeTestInitialSetup({ mapConfig: earthlike });
  const compile = (config: typeof earthlike.config) =>
    standardRecipe.compileConfig(setup, config)["hydrology-hydrography"].network;
  const baseline = compile(earthlike.config);
  const hydrography = earthlike.config["hydrology-hydrography"];
  const dense = compile({
    ...earthlike.config,
    "hydrology-hydrography": {
      ...hydrography,
      knobs: { ...hydrography.knobs, riverDensity: "dense" },
    },
  });

  expect(baseline.projectRiverNetwork.config.minorPercentile).toBeCloseTo(0.74);
  expect(baseline.projectRiverNetwork.config.majorPercentile).toBeCloseTo(0.95);
  expect(dense.projectRiverNetwork.config.minorPercentile).toBeCloseTo(0.67);
  expect(dense.projectRiverNetwork.config.majorPercentile).toBeCloseTo(0.91);
  expect(dense.computeBasinNetwork).toEqual(baseline.computeBasinNetwork);
  expect(compile(earthlike.config)).toEqual(baseline);
});
