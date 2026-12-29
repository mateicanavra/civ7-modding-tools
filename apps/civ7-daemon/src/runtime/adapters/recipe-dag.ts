import { buildRecipeDag, type RecipeDag } from "@swooper/mapgen-core/authoring/recipe-dag";
import { swooperStudioRecipeDagSources } from "@swooper/swooper-physics/standard/dag";

/** Identifies a recipe lookup failure without conflating it with DAG construction defects. */
export class RecipeDagNotFound extends Error {
  constructor(readonly recipeId: string) {
    super(`Unknown recipeId: ${recipeId}`);
    this.name = "RecipeDagNotFound";
  }
}

/** Select only an authored, namespaced recipe. The request cannot select an import path. */
export function readRecipeDag(recipeId: string): RecipeDag {
  const source = swooperStudioRecipeDagSources.find(({ id }) => id === recipeId);
  if (!source) throw new RecipeDagNotFound(recipeId);
  return buildRecipeDag({
    namespace: source.namespace,
    recipeId: source.recipeId,
    recipeKey: source.id,
    title: source.title,
    stages: source.stages,
  });
}
