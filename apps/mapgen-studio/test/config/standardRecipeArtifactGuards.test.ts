import { getCiv7StandardMapSizePreset } from "@civ7/map-policy";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import {
  STANDARD_RECIPE_CONFIG,
  STANDARD_RECIPE_CONFIG_SCHEMA,
  studioRecipeUiMeta as STANDARD_RECIPE_UI_META,
} from "@swooper/swooper-physics/standard/artifacts";
import { describe, expect, it } from "vitest";
import { admitPipelineConfig } from "@/browser-runner/pipelineConfig";
import { getRuntimeRecipe } from "@/browser-runner/recipeRuntime";
import { getRecipeDefaultCanonicalConfig } from "@/features/configAuthoring/canonicalConfig";
import {
  DEFAULT_STUDIO_RECIPE_ID,
  getRecipeArtifacts,
  STUDIO_RECIPE_ARTIFACTS,
} from "@/recipes/catalog";
import { TEST_GAME_SEED, TEST_MAP_SEED } from "../setup";

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function schemaProperties(schema: unknown): Record<string, unknown> {
  return isObject(schema) && isObject(schema.properties) ? schema.properties : {};
}

function getConfigAtPath(config: unknown, path: readonly string[]): unknown {
  let current = config;
  for (const segment of path) {
    if (!isObject(current) || !Object.prototype.hasOwnProperty.call(current, segment)) {
      throw new Error(`Config missing path ${path.join(".")}`);
    }
    current = current[segment];
  }
  return current;
}

function getSchemaAtPath(schema: unknown, path: readonly string[]): unknown {
  let current = schema;
  for (const segment of path) {
    const props = schemaProperties(current);
    if (!Object.prototype.hasOwnProperty.call(props, segment)) {
      throw new Error(`Schema missing path ${path.join(".")}`);
    }
    current = props[segment];
  }
  return current;
}

describe("standard recipe generated artifact guardrails", () => {
  it("keeps Studio catalog and runtime entries on the same standard artifacts", () => {
    expect(DEFAULT_STUDIO_RECIPE_ID).toBe("standard");

    const catalogEntry = getRecipeArtifacts("standard");
    const runtimeEntry = getRuntimeRecipe("standard");

    expect(catalogEntry.configSchema).toBe(STANDARD_RECIPE_CONFIG_SCHEMA);
    expect(catalogEntry.defaultCanonicalConfig.config).toEqual(STANDARD_RECIPE_CONFIG);
    expect(catalogEntry.uiMeta).toBe(STANDARD_RECIPE_UI_META);
    expect(runtimeEntry.configSchema).toBe(STANDARD_RECIPE_CONFIG_SCHEMA);
    expect(runtimeEntry.defaultConfig).toBe(STANDARD_RECIPE_CONFIG);
    expect(STUDIO_RECIPE_ARTIFACTS.map((entry) => entry.id)).toContain("standard");
  });

  it("constructs the complete default envelope from the generated standard config", () => {
    expect(getRecipeDefaultCanonicalConfig("standard").config).toEqual(STANDARD_RECIPE_CONFIG);
  });

  it("keeps generated Studio focus paths on public schema/default paths", () => {
    const stageSchemas = schemaProperties(STANDARD_RECIPE_CONFIG_SCHEMA);

    for (const stage of STANDARD_RECIPE_UI_META.stages) {
      expect(stageSchemas, `${stage.stageId} schema`).toHaveProperty(stage.stageId);
      expect(STANDARD_RECIPE_CONFIG, `${stage.stageId} default config`).toHaveProperty(
        stage.stageId
      );
      const stageSchema = stageSchemas[stage.stageId];
      const stageDefaults = (STANDARD_RECIPE_CONFIG as Record<string, unknown>)[stage.stageId];

      for (const step of stage.steps) {
        const focusPath = step.configFocusPathWithinStage;
        if (focusPath.length === 0) continue;
        getSchemaAtPath(stageSchema, focusPath);
        getConfigAtPath(stageDefaults, focusPath);
      }
    }
  });

  it("accepts every complete generated config unchanged through the current recipe schema", () => {
    const standardEntry = getRecipeArtifacts("standard");
    const catalogConfigs = standardEntry.catalogConfigs;
    const configs = [
      { id: "default", config: STANDARD_RECIPE_CONFIG },
      ...catalogConfigs.map((canonicalConfig) => ({
        id: canonicalConfig.id,
        config: canonicalConfig.config,
      })),
    ];

    expect(catalogConfigs.map((canonicalConfig) => canonicalConfig.id)).toEqual([
      "swooper-earthlike",
      "swooper-desert-mountains",
      "sundered-archipelago",
    ]);
    expect(catalogConfigs.map((canonicalConfig) => canonicalConfig.id)).toEqual(
      standardMapConfigs.map((config) => config.id)
    );
    expect(catalogConfigs.map((canonicalConfig) => canonicalConfig.config)).toEqual(
      standardMapConfigs.map((config) => config.config)
    );

    for (const { id, config } of configs) {
      const applied = admitPipelineConfig({
        schema: STANDARD_RECIPE_CONFIG_SCHEMA,
        config,
        label: id,
      });
      expect(applied.ok, `${id} admitted config`).toBe(true);
      if (!applied.ok)
        throw new Error(`${id} config admission errors: ${JSON.stringify(applied.errors)}`);
      expect(applied.value).toStrictEqual(config);
      expect(applied.value).not.toBe(config);
      expect(Object.isFrozen(applied.value)).toBe(true);
    }
  });

  it("rejects incomplete config JSON at the config boundary", () => {
    const [firstStage] = Object.keys(STANDARD_RECIPE_CONFIG);
    const incompleteConfig = { ...(STANDARD_RECIPE_CONFIG as Record<string, unknown>) };
    delete incompleteConfig[firstStage!];

    const applied = admitPipelineConfig({
      schema: STANDARD_RECIPE_CONFIG_SCHEMA,
      config: incompleteConfig,
      label: "incomplete",
    });

    expect(applied.ok).toBe(false);
    if (applied.ok) throw new Error("incomplete config was accepted");
    expect(applied.errors.length).toBeGreaterThan(0);
    expect(applied.errors.some((error) => error.path === "/config/incomplete")).toBe(true);
  });

  it("rejects unknown root keys and invalid JSON without repairing them", () => {
    const rootMetadataConfig = {
      ...(STANDARD_RECIPE_CONFIG as Record<string, unknown>),
      $schema: "sentinel",
    };
    for (const [label, config] of [
      ["null", null],
      ["root-metadata", rootMetadataConfig],
      ["date", new Date(0)],
      ["non-finite", Number.POSITIVE_INFINITY],
      ["class-instance", new (class CustomConfig {})()],
    ] as const) {
      const applied = admitPipelineConfig({
        schema: STANDARD_RECIPE_CONFIG_SCHEMA,
        config,
        label,
      });

      expect(applied.ok, label).toBe(false);
      if (applied.ok) throw new Error(`${label} config unexpectedly applied`);
      expect(applied.errors.length, label).toBeGreaterThan(0);
    }
  });

  it("admits the generated default config before worker compilation", () => {
    const runtimeEntry = getRuntimeRecipe("standard");
    const mapSize = getCiv7StandardMapSizePreset("MAPSIZE_STANDARD");

    const admitted = admitPipelineConfig({
      schema: runtimeEntry.configSchema,
      config: runtimeEntry.defaultConfig,
      label: "worker-default",
    });
    expect(admitted.ok).toBe(true);
    if (!admitted.ok) throw new Error(JSON.stringify(admitted.errors));

    const plan = runtimeEntry.recipe.compile(
      {
        mapSeed: TEST_MAP_SEED,
        gameSeed: TEST_GAME_SEED,
        mapSizeId: mapSize.id,
        dimensions: mapSize.dimensions,
        latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
        aliveMajorPlayerIds: [0, 1],
        options: {
          map: {},
          game: {},
          player: [
            { playerId: 0, options: {} },
            { playerId: 1, options: {} },
          ],
        },
      },
      admitted.value
    );
    expect(plan.nodes.length).toBeGreaterThan(0);
  });
});
