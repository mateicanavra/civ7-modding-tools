import { type MapConfigEnvelope, snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import {
  STANDARD_RECIPE_CONFIG,
  STANDARD_RECIPE_CONFIG_SCHEMA,
  studioRecipeUiMeta,
} from "../../../dist/recipes/standard-artifacts.js";
import { standardMapConfigs, studioDraftSetup } from "../../../dist/recipes/standard-map-configs.js";
import { validateStandardMapConfigSnapshotForSchema } from "../configs/standard-admission.js";
import { standardDraft } from "../draft.js";
import { standardLayerHints } from "../layer-hints.js";

export { standardMapConfigs, validateStandardMapConfigSnapshotForSchema };
export type { StandardMapConfigSnapshot } from "../configs/standard-admission.js";

function admitCanonicalConfig(value: unknown): MapConfigEnvelope {
  const snapshot = snapshotMapConfigEnvelope(value);
  if (!snapshot) throw new TypeError("Expected a complete portable map file");
  return validateStandardMapConfigSnapshotForSchema(snapshot, STANDARD_RECIPE_CONFIG_SCHEMA);
}

/** Browser metadata contains only data derived from the authored recipe and shipped choices. */
export const mapCatalogEntry = {
  id: studioRecipeUiMeta.recipeId,
  draft: studioDraftSetup,
  label: "Swooper Maps / Standard",
  configSchema: STANDARD_RECIPE_CONFIG_SCHEMA,
  defaultCanonicalConfig: admitCanonicalConfig({
    ...standardDraft,
    recipe: studioRecipeUiMeta.recipeId,
    config: STANDARD_RECIPE_CONFIG,
  }),
  catalogConfigs: standardMapConfigs.map(admitCanonicalConfig),
  uiMeta: studioRecipeUiMeta,
  layerHints: standardLayerHints,
  loadDag: async () => (await import("../../../dist/recipes/standard-dag.js")).standardRecipeDag,
  admitCanonicalConfig,
} as const;
