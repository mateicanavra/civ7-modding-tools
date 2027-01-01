import type { RecipeArtifacts } from "./catalog";

type LayerHints = RecipeArtifacts["layerHints"];
export type OverlaySuggestion = NonNullable<NonNullable<LayerHints>["overlays"]>[number];

const empty: readonly OverlaySuggestion[] = [];

/** Only offer pairings declared by this catalog entry. The active step must emit both layers. */
export function getOverlaySuggestions(hints: LayerHints): readonly OverlaySuggestion[] {
  return hints?.overlays ?? empty;
}
