import type { RecipeDagLoadStatus } from "@swooper/mapgen-studio-ui";
import { useQuery } from "@tanstack/react-query";
import { orpc, type orpcClient } from "../../lib/orpc";

export type RecipeDagQueryView = Readonly<{
  dag: Awaited<ReturnType<typeof orpcClient.authoring.recipeDag>> | null;
  status: RecipeDagLoadStatus;
  error: string | null;
}>;

/** Load on first activation. The compiled graph changes only on a new build. */
export function useRecipeDagQuery(
  recipeId: string,
  options: Readonly<{ enabled: boolean }>
): RecipeDagQueryView {
  const query = useQuery(
    orpc.authoring.recipeDag.queryOptions({
      input: { recipeId },
      enabled: options.enabled,
      staleTime: Infinity,
    })
  );

  if (query.data) return { dag: query.data, status: "ready", error: null };
  if (query.isError) {
    return { dag: null, status: "error", error: "Failed to load the recipe pipeline." };
  }
  if (!options.enabled) return { dag: null, status: "idle", error: null };
  return { dag: null, status: "loading", error: null };
}
