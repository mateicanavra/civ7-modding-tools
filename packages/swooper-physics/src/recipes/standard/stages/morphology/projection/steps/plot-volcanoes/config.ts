import { artifacts as hydrographyArtifacts } from "../../../../../../../domain/hydrology/modules/hydrography/artifacts/index.js";
import { artifacts as morphologyLandformsArtifacts } from "../../../../../../../domain/morphology/modules/landforms/artifacts/index.js";
import { defineStep } from "@civ7/mapgen-core/authoring/contracts";
import { STANDARD_COMPLETIONS } from "../../../../../completions.js";

/**
 * A planned volcano can overlap a hill. Stamp the volcano last so the hill
 * writer cannot replace its mountain terrain after readback.
 */
export const config = defineStep({
  id: "plot-volcanoes",
  engine: [
    "setTerrainType",
    "setFeatureType",
    "readCurrentMapWaterMask",
    "readCurrentMapTerrainTypes",
    "readCurrentMapFeatureTypes",
  ] as const,
  requires: [
    STANDARD_COMPLETIONS.mountainsPlotted,
    hydrographyArtifacts.hydrography,
    morphologyLandformsArtifacts.volcanoes,
  ],
  provides: [STANDARD_COMPLETIONS.volcanoesPlotted],
});
