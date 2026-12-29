import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "bun:test";
import { buildRecipeDag } from "@civ7/mapgen-core/authoring/recipe-dag";
import { inspectGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { authoringTargets, projectSwooperMapConfigCatalog } from "../../src/authoring/index.js";
import { studioRecipeUiMeta } from "../../dist/recipes/standard-artifacts.js";
import { standardRecipeDag } from "../../dist/recipes/standard-dag.js";
import shippedRecipe from "../../dist/recipes/standard.js";
import { standardStageContractManifest } from "../../src/recipes/standard/contract-manifest.js";
import { compileTypes } from "../../src/tools/generate-studio-recipe-types.js";
import standardRecipe from "../../src/recipes/standard/recipe.js";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const configs = projectSwooperMapConfigCatalog();
const catalogPlan = authoringTargets.mapCatalogMetadata.createPlan(configs);
const recipePlan = await authoringTargets.recipeAuthoringMetadata.createPlan(compileTypes);

describe("Swooper definition authoring targets", () => {
  it("owns one finite deterministic table of cold metadata plans", async () => {
    expect(Object.keys(authoringTargets)).toEqual([
      "mapCatalogMetadata",
      "recipeAuthoringMetadata",
    ]);
    expect(Object.values(authoringTargets).map((target) => target.id)).toEqual([
      "map-catalog-metadata",
      "recipe-authoring-metadata",
    ]);
    expect(catalogPlan.files.map((file) => file.relativePath)).toEqual([
      "dist/recipes/standard-map-config.schema.json",
      "dist/recipes/standard-map-configs.js",
      "dist/recipes/standard-map-configs.d.ts",
    ]);
    expect(recipePlan.files.map((file) => file.relativePath)).toEqual([
      "dist/recipes/standard.schema.json",
      "dist/recipes/standard.defaults.json",
      "dist/recipes/standard.d.ts",
      "dist/recipes/standard-artifacts.js",
      "dist/recipes/standard-artifacts.d.ts",
      "dist/recipes/standard-dag.js",
      "dist/recipes/standard-dag.d.ts",
    ]);

    expect(authoringTargets.mapCatalogMetadata.createPlan(configs)).toEqual(catalogPlan);
    await expect(
      authoringTargets.recipeAuthoringMetadata.createPlan(compileTypes)
    ).resolves.toEqual(recipePlan);
  });

  it("bundles the public authoring entry for a browser without Node shims", async () => {
    const result = await Bun.build({
      entrypoints: [fileURLToPath(import.meta.resolve("@swooper/swooper-physics/authoring"))],
      target: "browser",
    });
    expect(result.outputs[0]?.size).toBeGreaterThan(0);
  });

  it("publishes catalog types without a dependency on a Studio host", () => {
    const declaration = catalogPlan.files.find(
      (file) => file.relativePath === "dist/recipes/standard-map-configs.d.ts"
    );
    expect(declaration?.content).toContain('from "@civ7/mapgen-config"');
    expect(declaration?.content).not.toContain("@civ7/studio");
  });

  it("keeps every declared target current with its source-derived plan", async () => {
    await expect(
      inspectGeneratedFilePlan(catalogPlan, { outputRoot: packageRoot })
    ).resolves.toEqual({ kind: "current" });
    await expect(
      inspectGeneratedFilePlan(recipePlan, { outputRoot: packageRoot })
    ).resolves.toEqual({ kind: "current" });
  });

  it("matches generated step identities to the runtime recipe", () => {
    expect(
      studioRecipeUiMeta.stages.flatMap((stage) => stage.steps.map((step) => step.fullStepId))
    ).toEqual(standardRecipe.recipe.steps.map((step) => step.id));
  });

  it("ships the complete authored graph in preview execution order", () => {
    expect(standardRecipeDag).toEqual(buildRecipeDag({
      recipeId: "standard",
      namespace: "mod-swooper-maps",
      title: "Swooper Maps / Standard",
      stages: standardStageContractManifest,
    }));
    expect(standardRecipeDag.recipeKey).toBe(`${studioRecipeUiMeta.namespace}/${studioRecipeUiMeta.recipeId}`);
    expect(standardRecipeDag.stages.flatMap((stage) => stage.steps.map((step) => step.fullStepId)))
      .toEqual(shippedRecipe.recipe.steps.map((step) => step.id));
  });

  it("keeps parallel river artifacts distinct from completion requirements", () => {
    const rivers = standardRecipeDag.stages.find((stage) => stage.stageId === "map-rivers");
    const plot = rivers?.steps.find((step) => step.stepId === "plot-rivers");
    expect(plot?.completionRequires).toContain("completion:map.elevation-built");
    expect(plot?.completionProvides).toContain("completion:map.rivers-plotted");
    const networkInputs = standardRecipeDag.edges.filter(
      ({ from, to }) => from.fullStepId === "mod-swooper-maps.standard.hydrology-hydrography.network"
        && to.fullStepId === plot?.fullStepId
    );
    expect(networkInputs.map(({ artifact }) => artifact.id).sort()).toEqual([
      "artifact:hydrology.hydrography",
      "artifact:hydrology.lakePlan",
      "artifact:morphology.topography",
    ]);
  });
});
