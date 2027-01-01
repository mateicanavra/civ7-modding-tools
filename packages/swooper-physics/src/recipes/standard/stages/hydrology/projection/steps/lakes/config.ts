import { artifacts as hydrographyArtifacts } from "../../../../../../../domain/hydrology/modules/hydrography/artifacts/index.js";
import { artifacts as morphologyLandformsArtifacts } from "../../../../../../../domain/morphology/modules/landforms/artifacts/index.js";
import { defineStep } from "@civ7/mapgen-core/authoring/contracts";
import { STANDARD_COMPLETIONS } from "../../../../../completions.js";

/**
 * Defines the engine-facing lake projection boundary over Hydrology intent and
 * Morphology's protected mountain and volcano surfaces. The implementation owns
 * Civ7 mutation and emits readback only through local trace, metrics, and
 * visualization facets.
 */
export const config = defineStep({
  id: "lakes",
  description: "Projects admitted lake intent and records immutable projection evidence.",
  engine: ["stampLakes"] as const,
  requires: [
    // stampLakes refreshes and reads the entire terrain, not just the planned lake cells.
    STANDARD_COMPLETIONS.mountainsPlotted,
    STANDARD_COMPLETIONS.volcanoesPlotted,
    hydrographyArtifacts.lakePlan,
    morphologyLandformsArtifacts.mountains,
    morphologyLandformsArtifacts.volcanoes,
  ],
  provides: [hydrographyArtifacts.projectedLakes],
});
