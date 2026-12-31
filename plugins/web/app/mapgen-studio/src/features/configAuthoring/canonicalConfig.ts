import { type MapConfigEnvelope, snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import { findRecipeArtifacts, getRecipeArtifacts } from "../../recipes/catalog";

/** Narrows external config input to record-shaped, non-array data before schema admission. */
export function isPlainObject(value: unknown): value is Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Admits a complete canonical envelope only when both envelope and recipe config are valid. */
export function admitCanonicalConfig(value: unknown): MapConfigEnvelope | undefined {
  const canonicalConfig = snapshotMapConfigEnvelope(value);
  if (canonicalConfig === undefined) return undefined;
  const recipe = findRecipeArtifacts(canonicalConfig.recipe);
  if (recipe === null) return undefined;
  try {
    return recipe.admitCanonicalConfig(canonicalConfig) === canonicalConfig
      ? canonicalConfig
      : undefined;
  } catch {
    return undefined;
  }
}

/** Replaces canonical config data while preserving the envelope identity and recipe owner. */
export function replaceCanonicalConfig(
  current: MapConfigEnvelope,
  config: unknown
): MapConfigEnvelope | undefined {
  return admitCanonicalConfig({ ...current, config });
}

/** Creates an admitted canonical envelope with caller-supplied presentation identity. */
export function createNamedCanonicalConfig(args: {
  current: MapConfigEnvelope;
  id: string;
  name: string;
  description?: string;
}): MapConfigEnvelope | undefined {
  return admitCanonicalConfig({
    ...args.current,
    id: args.id,
    name: args.name,
    description: args.description ?? "Studio configuration.",
  });
}

/** Returns an isolated copy of the recipe default so authoring cannot mutate catalog state. */
export function getRecipeDefaultCanonicalConfig(recipeId: string): MapConfigEnvelope {
  return getRecipeArtifacts(recipeId).defaultCanonicalConfig;
}

/** Portable files and older snapshots carry no project origin. Pipeline edits keep this metadata. */
export function hasRecipePlaceholder(draft: MapConfigEnvelope): boolean {
  const initial = findRecipeArtifacts(draft.recipe)?.defaultCanonicalConfig;
  return (
    !!initial &&
    draft.id === initial.id &&
    draft.name === initial.name &&
    draft.description === initial.description
  );
}
