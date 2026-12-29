import { safe } from "@orpc/client";
import { orpcClient, type StudioOutputs } from "../../lib/orpc";

type Civ7Reads = StudioOutputs["control"];
export type Civ7SetupSnapshot = Civ7Reads["setupConfig"]["setup"];
export type Civ7SetupParameter = Civ7SetupSnapshot["parameters"][number];
export type Civ7SetupCatalog = Civ7Reads["setupCatalog"]["catalog"];
export type Civ7SetupCatalogOption = Pick<Civ7SetupCatalog["leaders"][number], "value" | "label">;
export type Civ7SavedSetupConfiguration = Civ7Reads["savedConfigs"]["configurations"][number];

/** Refresh the live setup once per accepted game event, not on window focus. */
export async function fetchCiv7SetupConfig(options: { signal?: AbortSignal } = {}) {
  const result = await safe(orpcClient.control.setupConfig({}, options));
  if (result.isSuccess) return result.data;
  return {
    ok: false as const,
    error: "Civ7 setup config unavailable",
    observedAt: undefined,
  };
}
