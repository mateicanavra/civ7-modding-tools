import { type MapConfigEnvelope, snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import type { RecipeDag } from "@civ7/mapgen-core/authoring/recipe-dag";
import type { XSchema } from "typebox/schema";

export type StudioRecipeId = string;

type StudioRecipeUiMeta = Readonly<{
  namespace: string;
  recipeId: string;
  stages: ReadonlyArray<
    Readonly<{
      stageId: string;
      stageLabel: string;
      steps: ReadonlyArray<
        Readonly<{
          stepId: string;
          stepLabel: string;
          fullStepId: string;
          configFocusPathWithinStage: ReadonlyArray<string>;
        }>
      >;
    }>
  >;
}>;

export type RecipeArtifacts = Readonly<{
  id: StudioRecipeId;
  label: string;
  /** Raw JSON Schema used for interpreted config validation and the authoring UI. */
  configSchema: XSchema;
  /** Complete default installed atomically when the recipe is selected. */
  defaultCanonicalConfig: MapConfigEnvelope;
  /** Complete named configs available in the bundled catalog. */
  catalogConfigs: ReadonlyArray<MapConfigEnvelope>;
  /** UI-facing stage metadata derived from the authored recipe source. */
  uiMeta: StudioRecipeUiMeta;
  /** Load only the graph data shipped alongside this recipe's preview worker. */
  loadDag: () => Promise<RecipeDag>;
  /** Applies recipe-owned semantic admission without rebuilding the envelope. */
  admitCanonicalConfig: (config: MapConfigEnvelope) => MapConfigEnvelope;
}>;

export type RecipeOption = Readonly<{ id: StudioRecipeId; label: string }>;

import {
  standardMapConfigs as swooperStandardMapConfigs,
  validateStandardMapConfigSnapshotForSchema,
} from "@swooper/swooper-physics/catalog";
import {
  STANDARD_RECIPE_CONFIG_SCHEMA as swooperStandardConfigSchema,
  STANDARD_RECIPE_CONFIG as swooperStandardDefaultConfig,
  studioRecipeUiMeta as swooperStandardUiMeta,
} from "@swooper/swooper-physics/standard/artifacts";

function requireCanonicalConfig(value: unknown, label: string): MapConfigEnvelope {
  const snapshot = snapshotMapConfigEnvelope(value);
  if (snapshot === undefined) throw new TypeError(`Invalid Studio config: ${label}`);
  return snapshot;
}

const standardCatalogConfigs = swooperStandardMapConfigs.map((canonicalConfig) =>
  requireCanonicalConfig(canonicalConfig, canonicalConfig.id)
);

const standardDefaultCanonicalConfig = requireCanonicalConfig(
  {
    id: "studio-current",
    name: "Studio Current",
    description: "Current Studio configuration.",
    recipe: "standard",
    sortIndex: 9999,
    latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
    config: swooperStandardDefaultConfig,
  },
  "standard default"
);

/** Canonical registry pairing each Studio recipe with its schemas, defaults, catalog, and UI metadata. */
export const STUDIO_RECIPE_ARTIFACTS: readonly RecipeArtifacts[] = [
  {
    id: "standard",
    label: "Swooper Maps / Standard",
    configSchema: swooperStandardConfigSchema,
    defaultCanonicalConfig: standardDefaultCanonicalConfig,
    catalogConfigs: standardCatalogConfigs,
    uiMeta: swooperStandardUiMeta,
    loadDag: async () => (await import("./standard-dag")).standardRecipeDag,
    admitCanonicalConfig: (config) =>
      validateStandardMapConfigSnapshotForSchema(config, swooperStandardConfigSchema),
  },
] as const;

/** Presentation-safe recipe choices derived from the canonical artifact registry. */
export const STUDIO_RECIPE_OPTIONS: readonly RecipeOption[] = STUDIO_RECIPE_ARTIFACTS.map((r) => ({
  id: r.id,
  label: r.label,
}));

/** Selects the first registered recipe while retaining the standard-recipe bootstrap fallback. */
export const DEFAULT_STUDIO_RECIPE_ID: StudioRecipeId =
  STUDIO_RECIPE_ARTIFACTS[0]?.id ?? "standard";

/** Looks up recipe-owned artifacts without throwing for an unregistered identity. */
export function findRecipeArtifacts(recipeId: StudioRecipeId): RecipeArtifacts | null {
  return STUDIO_RECIPE_ARTIFACTS.find((recipe) => recipe.id === recipeId) ?? null;
}

/** Requires a registered recipe and fails at the ownership boundary when it is unknown. */
export function getRecipeArtifacts(recipeId: StudioRecipeId): RecipeArtifacts {
  const recipe = findRecipeArtifacts(recipeId);
  if (recipe === null) throw new Error(`Unknown recipeId: ${recipeId}`);
  return recipe;
}

/** Namespaced identity of the registered recipe's authored graph. */
export function getRecipeDagId(recipeId: StudioRecipeId): string {
  const { namespace, recipeId: authoredRecipeId } = getRecipeArtifacts(recipeId).uiMeta;
  return `${namespace}/${authoredRecipeId}`;
}

/** Never present a different recipe's graph under the current preview. */
export async function loadRecipeDag(recipeId: StudioRecipeId): Promise<RecipeDag> {
  const recipe = getRecipeArtifacts(recipeId);
  const dag = await recipe.loadDag();
  if (
    dag?.recipeKey !== getRecipeDagId(recipeId) ||
    dag.recipeId !== recipe.uiMeta.recipeId ||
    dag.namespace !== recipe.uiMeta.namespace
  ) {
    throw new Error("The bundled pipeline does not match the selected recipe.");
  }
  return dag;
}
