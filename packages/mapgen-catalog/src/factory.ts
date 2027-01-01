import type { MapDefinition } from "@civ7/mapgen-game";
import { catalogOf, type MapMetadata } from "./catalog.js";

export { createMapHeadlessAdapter, type MapHostSetup } from "@civ7/mapgen-game";

export type MapCatalogEntry = MapMetadata & Readonly<{ load: () => Promise<MapDefinition> }>;

/** Compose an explicit set without loading any shipped product or host. */
export const createMapCatalog = catalogOf<MapCatalogEntry>;
export type MapCatalog = ReturnType<typeof createMapCatalog>;
