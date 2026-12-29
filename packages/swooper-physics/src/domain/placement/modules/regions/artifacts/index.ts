import { defineArtifactCatalog } from "@civ7/mapgen-core/authoring/contracts";
import { artifact as landmassRegionSlotByTile } from "./landmass-region-slot-by-tile.artifact.js";

/** Immutable gameplay-region classification owned by Placement regions. */
export const artifacts = defineArtifactCatalog({ landmassRegionSlotByTile });
