import { mapCatalog } from "@civ7/mapgen-catalog";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import {
  STANDARD_RECIPE_CONFIG,
  STANDARD_RECIPE_CONFIG_SCHEMA,
} from "@swooper/swooper-physics/standard/artifacts";
import { describe, expect, it } from "vitest";
import { admitCanonicalConfig } from "@/features/configAuthoring/canonicalConfig";
import { getRecipeArtifacts, STUDIO_RECIPE_ARTIFACTS } from "@/recipes/catalog";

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

describe("shared map catalog", () => {
  it("presents the shipped Standard presets in declared order", () => {
    const entry = getRecipeArtifacts("standard");
    expect(entry.configSchema).toEqual(STANDARD_RECIPE_CONFIG_SCHEMA);
    expect(entry.defaultCanonicalConfig.config).toEqual(STANDARD_RECIPE_CONFIG);
    expect(entry.catalogConfigs.map(({ id }) => id)).toEqual([
      "swooper-earthlike",
      "swooper-desert-mountains",
      "sundered-archipelago",
    ]);
    expect(entry.catalogConfigs).toEqual(standardMapConfigs);
  });

  it.each(STUDIO_RECIPE_ARTIFACTS)("keeps $id focus on authored settings", (entry) => {
    for (const stage of entry.uiMeta.stages) {
      for (const step of stage.steps) {
        for (const path of step.settingsPaths) {
          getSchemaAtPath(entry.configSchema, path);
          getConfigAtPath(entry.defaultCanonicalConfig.config, path);
        }
      }
    }
  });

  it.each(STUDIO_RECIPE_ARTIFACTS)("selects the same $id document in the worker", async (entry) => {
    const definition = await mapCatalog.get(entry.id).load();
    for (const draft of [entry.defaultCanonicalConfig, ...entry.catalogConfigs]) {
      const document = admitCanonicalConfig(draft);
      expect(document).toStrictEqual(draft);
      expect(definition.select(document).envelope).toStrictEqual(draft);
    }
  });
});
