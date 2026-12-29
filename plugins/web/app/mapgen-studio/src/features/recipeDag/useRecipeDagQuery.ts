import type { RecipeDag } from "@civ7/mapgen-core/authoring/recipe-dag";
import type { RecipeDagLoadStatus } from "@civ7/mapgen-studio-ui";
import { useQuery } from "@tanstack/react-query";
import { loadRecipeDag } from "../../recipes/catalog";

export type RecipeDagQueryView = Readonly<{
  dag: RecipeDag | null;
  status: RecipeDagLoadStatus;
  error: string | null;
}>;

/** Load on first activation. The compiled graph changes only on a new build. */
export function useRecipeDagQuery(
  recipeId: string,
  options: Readonly<{ enabled: boolean }>
): RecipeDagQueryView {
  const query = useQuery({
    queryKey: ["recipeDag", recipeId],
    queryFn: () => loadRecipeDag(recipeId),
    enabled: options.enabled,
    staleTime: Infinity,
    networkMode: "always",
    retry: false,
  });

  if (query.data) return { dag: query.data, status: "ready", error: null };
  if (query.isError) {
    return {
      dag: null,
      status: "error",
      error: "No matching pipeline is available for this recipe.",
    };
  }
  if (!options.enabled) return { dag: null, status: "idle", error: null };
  return { dag: null, status: "loading", error: null };
}
