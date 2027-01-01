import { type MapCatalogEntry, mapCatalog } from "@civ7/mapgen-catalog/editor";
import type { RecipeDag } from "@civ7/mapgen-core/authoring/recipe-dag";

export type StudioRecipeId = string;
export type RecipeArtifacts = MapCatalogEntry;
export type RecipeOption = Readonly<{ id: StudioRecipeId; label: string }>;

/** Editor metadata in the order declared by the shared catalog. */
export const STUDIO_RECIPE_ARTIFACTS = mapCatalog.entries;

/** Presentation-safe recipe choices derived from the canonical artifact registry. */
export const STUDIO_RECIPE_OPTIONS: readonly RecipeOption[] = STUDIO_RECIPE_ARTIFACTS.map((r) => ({
  id: r.id,
  label: r.label,
}));

const [initial] = STUDIO_RECIPE_ARTIFACTS;
if (!initial) throw new Error("Studio requires a registered recipe.");
/** The first catalog entry opens when no recipe is selected. */
export const DEFAULT_STUDIO_RECIPE_ID = initial.id;

/** Look up a possibly unavailable recipe from a saved selection. */
export function findRecipeArtifacts(recipeId: StudioRecipeId): RecipeArtifacts | null {
  return mapCatalog.find(recipeId) ?? null;
}

/** Require a registered recipe when rendering or running the active selection. */
export function getRecipeArtifacts(recipeId: StudioRecipeId): RecipeArtifacts {
  return mapCatalog.get(recipeId);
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
