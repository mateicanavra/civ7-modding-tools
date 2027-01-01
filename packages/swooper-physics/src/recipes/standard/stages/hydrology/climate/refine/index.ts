import { createStage, Type } from "@civ7/mapgen-core/authoring";
import hydrology from "../../../../../../domain/hydrology/index.js";
import { orderStandardStageSteps } from "../../../../contract-manifest.js";
import { ClimateRefineStep } from "./steps/climate-refine/step.js";

// The knob is the only public switch. Keep the authored thresholds in saved maps
// so switching the cryosphere back on restores the author's original settings.
const refine = ClimateRefineStep.contract.schema;
const state = hydrology.cryosphere.ops.computeCryosphereState;
const thresholds = state.strategies["temperature-thresholds"];
const authoredState = Type.Union(
  [
    Type.Object(
      { strategy: Type.Literal(thresholds.id), config: thresholds.config },
      {
        additionalProperties: false,
        description: `Configuration for the "${thresholds.id}" strategy of operation "${state.id}".`,
      }
    ),
  ],
  { default: state.defaultConfig, description: `Strategy selection for operation "${state.id}".` }
);

const HydrologyCryosphereKnobSchema = Type.Union([Type.Literal("off"), Type.Literal("on")], {
  default: "on",
  description:
    'Cryosphere enablement ("on"|"off"). Controls bounded feedback and cryosphere artifacts; does not add compat paths.',
});

const knobsSchema = Type.Object(
  {
    /**
     * Cryosphere enablement.
     *
     * Stage scope:
     * - When off: disables bounded albedo feedback and disables cryosphere products deterministically.
     */
    cryosphere: HydrologyCryosphereKnobSchema,
  },
  {
    description:
      "Hydrology climate-refine cryosphere knob. Applies after defaulted refinement controls as a deterministic transform; baseline owns atmospheric and thermal forcing.",
  }
);

/**
 * Preserves baseline precipitation, surface wetness and codec while applying bounded albedo and cryosphere
 * refinement in the post-hydrography climate pass.
 */
export default createStage({
  id: "hydrology-climate-refine",
  knobsSchema,
  public: Type.Object(
    {
      "climate-refine": Type.Object(
        { ...refine.properties, computeCryosphereState: authoredState },
        { additionalProperties: false, description: ClimateRefineStep.contract.description }
      ),
    },
    { additionalProperties: false }
  ),
  compile: ({ config, knobs }) => {
    const climate = config["climate-refine"];
    if (knobs.cryosphere === "on") return config;
    const feedback = climate.applyAlbedoFeedback;
    return {
      "climate-refine": {
        ...climate,
        applyAlbedoFeedback: {
          ...feedback,
          config: { ...feedback.config, iterations: 0 },
        },
        computeCryosphereState: {
          strategy: "ice-free" as const,
          config: { baseAlbedo: climate.computeCryosphereState.config.baseAlbedo },
        },
      },
    };
  },
  steps: orderStandardStageSteps("hydrology-climate-refine", {
    "climate-refine": ClimateRefineStep,
  }),
});
