import { catalogOf, type MapMetadata } from "./catalog.js";
import { shipped } from "./shipped.js";

export { type StudioDraftSetup, supportsStudioDraftSetup } from "@civ7/mapgen-game/setup";
export type { MapMetadata as MapCatalogEntry } from "./catalog.js";

/** Inspect settings, presets and pipeline graphs without shipping recipe code to the editor. */
export const mapCatalog = catalogOf<MapMetadata>(Object.values(shipped));
export type MapCatalog = typeof mapCatalog;
