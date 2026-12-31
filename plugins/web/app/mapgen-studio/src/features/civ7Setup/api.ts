import type { StudioOutputs } from "../../lib/orpc";

type Civ7Reads = StudioOutputs["control"];
export type Civ7SetupCatalog = Civ7Reads["setupCatalog"]["catalog"];
export type Civ7SetupCatalogOption = Pick<Civ7SetupCatalog["leaders"][number], "value" | "label">;
export type Civ7SavedSetupConfiguration = Civ7Reads["savedConfigs"]["configurations"][number];
