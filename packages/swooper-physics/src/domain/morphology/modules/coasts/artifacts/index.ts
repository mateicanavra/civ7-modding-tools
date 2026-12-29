import { defineArtifactCatalog } from "@civ7/mapgen-core/authoring/contracts";
import { artifact as baseCoastline } from "./base-coastline.artifact.js";
import { artifact as resolvedCoastline } from "./resolved-coastline.artifact.js";

/** Immutable base-coastline evidence published by the Morphology coasts branch. */
export const artifacts = defineArtifactCatalog({ baseCoastline, resolvedCoastline });
