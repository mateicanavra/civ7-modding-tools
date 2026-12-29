import { describe, expect, it } from "bun:test";
import { createMapContext } from "@swooper/mapgen-core";
import { decodeBoundedJsonLogSeries } from "@swooper/mapgen-core/lib/log";
import { createStandardHeadlessAdapter } from "../../../src/recipes/standard/headless.js";
import standardRecipe from "../../../src/recipes/standard/recipe.js";
import { createStandardRecipeTestInitialSetup, standardMapConfig } from "./fixtures/standard-recipe.js";

function draw(mapSeed: number, gameSeed: number) {
  const plan = standardRecipe.compile(
    createStandardRecipeTestInitialSetup({ mapSeed, gameSeed }),
    standardMapConfig.config
  );
  const setup = standardRecipe.inspectPlan(plan).initialSetup.value;
  const adapter = createStandardHeadlessAdapter(setup);
  return ["placement/discoveries", "projection/coasts", "placement/discoveries"].map(
    (label) => adapter.getRandomNumber(10000, label)
  );
}

describe("Standard headless execution", () => {
  it("preserves the release receipt protocol for an explicit sink without inventing discovery counts", () => {
    const plan = standardRecipe.compile(
      createStandardRecipeTestInitialSetup({ mapSeed: 1780185340, gameSeed: 1780185341 }),
      standardMapConfig.config
    );
    const setup = standardRecipe.inspectPlan(plan).initialSetup.value;
    const adapter = createStandardHeadlessAdapter(setup);
    const lines: string[] = [];
    const context = createMapContext({
      setup: plan.setup,
      adapter,
      emitEvidence: (line) => lines.push(line),
    });
    standardRecipe.execute(context, plan, { log: () => {} });
    for (const marker of [
      "FEATURE_APPLY_V1",
      "NATURAL_WONDER_PLAN_V1",
      "NATURAL_WONDER_PLAN_INPUT_V4",
      "NATURAL_WONDER_PLACEMENT_V1",
      "RESOURCE_PLACEMENT_V1",
      "PLACEMENT_PARITY_V1",
      "FINAL_RIVER_PARITY_V1",
    ]) {
      expect(decodeBoundedJsonLogSeries(lines, marker)).toHaveLength(1);
    }
    expect(lines.some((line) => line.includes("DISCOVERY_PLACEMENT_V1"))).toBe(false);
    expect(lines.some((line) => line.includes("[elevation-projection]"))).toBe(false);
  }, 30_000);

  it("starts fresh label streams from the signed map seed, independent of game seed", () => {
    expect(draw(1018, 1)).toEqual([9104, 6083, 6927]);
    expect(draw(1018, 2)).toEqual([9104, 6083, 6927]);
    expect(draw(-1018, 1)).toEqual([292, 1559, 5187]);
  });
});
