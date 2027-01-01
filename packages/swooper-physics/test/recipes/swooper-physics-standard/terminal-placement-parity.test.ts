import { expect, it } from "bun:test";
import { CIV7_BROWSER_TABLES_V0 } from "@civ7/map-policy";
import { STANDARD_COMPLETIONS } from "../../../src/recipes/standard/completions.js";
import standardRecipe from "../../../src/recipes/standard/recipe.js";
import {
  createStandardRecipeTestInitialSetup,
  runStandardRecipeTestMap,
  standardMapConfig,
} from "./fixtures/standard-recipe.js";

it("requires the final placement call before observing engine parity", () => {
  const { nodes } = standardRecipe.compile(
    createStandardRecipeTestInitialSetup(),
    standardMapConfig.config
  );
  const terminal = nodes.find((node) => node.stepId.endsWith(".observe-placement-parity"));
  expect(terminal?.requires).toContain(STANDARD_COMPLETIONS.advancedStartsAssigned);
});

it("reports water drift introduced at the last advanced-start call", () => {
  let changedTile = -1;
  const observations: unknown[] = [];
  const { adapter } = runStandardRecipeTestMap({
    presetId: "MAPSIZE_TINY",
    mapSeed: 1234,
    gameSeed: -1234,
    aliveMajorPlayerIds: [0, 1],
    prepare({ adapter, preset }) {
      // Simulate one late engine fault. An earlier snapshot of this map reports zero drift.
      const assign = adapter.assignAdvancedStartRegions.bind(adapter);
      adapter.assignAdvancedStartRegions = () => {
        assign();
        changedTile = adapter.readCurrentMapWaterMask().indexOf(0);
        if (changedTile < 0) throw new Error("Expected at least one land tile for fault injection.");
        const { width } = preset.dimensions;
        adapter.setTerrainType(
          changedTile % width,
          Math.floor(changedTile / width),
          CIV7_BROWSER_TABLES_V0.terrainTypeIndices.TERRAIN_OCEAN
        );
      };
    },
    execution: {
      facets: {
        metrics(projection) {
          const parity = projection["placement.parity"];
          if (parity !== undefined) observations.push(parity);
        },
      },
    },
  });
  expect(adapter.calls.assignAdvancedStartRegions).toBe(1);
  expect(adapter.readCurrentMapWaterMask()[changedTile]).toBe(1);
  expect(observations).toEqual([expect.objectContaining({ waterDriftCount: 1 })]);
}, 30_000);
