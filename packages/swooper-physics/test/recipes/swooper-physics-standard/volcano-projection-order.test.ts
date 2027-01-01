import { expect, it } from "bun:test";
import { CIV7_BROWSER_TABLES_V0 } from "@civ7/map-policy";
import { readArtifact } from "@civ7/mapgen-core/authoring";
import { artifacts } from "../../../src/domain/morphology/modules/landforms/artifacts/index.js";
import { STANDARD_COMPLETIONS } from "../../../src/recipes/standard/completions.js";
import standardRecipe from "../../../src/recipes/standard/recipe.js";
import {
  createStandardRecipeTestInitialSetup,
  runStandardRecipeTestMap,
  standardMapConfig,
} from "./fixtures/standard-recipe.js";

it("requires hill terrain to be written before volcanoes validate their mountain terrain", () => {
  const { nodes } = standardRecipe.compile(
    createStandardRecipeTestInitialSetup(),
    standardMapConfig.config
  );
  const volcanoes = nodes.find((node) =>
    node.provides.includes(STANDARD_COMPLETIONS.volcanoesPlotted)
  );
  expect(volcanoes?.requires).toContain(STANDARD_COMPLETIONS.mountainsPlotted);
});

it("keeps volcano terrain and feature together where a vent overlaps a planned hill", () => {
  // This Earthlike seed exercises both writers. A water-mask check cannot distinguish
  // a hill from a mountain, and the volcano feature survives either write order.
  const { context, adapter, preset } = runStandardRecipeTestMap({
    presetId: "MAPSIZE_TINY",
    mapSeed: 1234,
    gameSeed: -1234,
    aliveMajorPlayerIds: [0, 1],
  });
  const { hillMask } = readArtifact(context, artifacts.mountains);
  const { volcanoes } = readArtifact(context, artifacts.volcanoes);
  const overlaps = volcanoes.filter(({ tileIndex }) => hillMask[tileIndex] === 1);
  expect(overlaps.length).toBeGreaterThan(0);
  const { width } = preset.dimensions;
  for (const { tileIndex } of overlaps) {
    const x = tileIndex % width;
    const y = Math.floor(tileIndex / width);
    expect(adapter.getFeatureType(x, y)).toBe(CIV7_BROWSER_TABLES_V0.featureTypes.FEATURE_VOLCANO);
    expect(adapter.getTerrainType(x, y)).toBe(
      CIV7_BROWSER_TABLES_V0.terrainTypeIndices.TERRAIN_MOUNTAIN
    );
  }
}, 30_000);
