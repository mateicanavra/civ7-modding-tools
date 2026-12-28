import { createStage, Type } from "@swooper/mapgen-core/authoring";
import hydrology from "../../../../../../domain/hydrology/index.js";
import { orderStandardStageSteps } from "../../../../contract-manifest.js";
import { HYDROLOGY_DRYNESS_WETNESS_SCALE } from "../model/policy/climate-knob-policy.js";
import { ClimateBaselineStep } from "./steps/climate-baseline/step.js";

const baseline = ClimateBaselineStep.contract.schema;
const moisture = hydrology.climate.ops.computeMoistureForcing;
const rates = moisture.strategies["source-limited"].config;

// The public cap is 2. The compiled step accepts the wet preset's 2.3.
const authoredRates = Type.With(rates, {
  properties: {
    ...rates.properties,
    wetnessScale: Type.With(rates.properties.wetnessScale, { maximum: 2 }),
  },
});
const authoredMoisture = Type.With(moisture.config, {
  anyOf: [
    Type.Object(
      { strategy: Type.Literal("source-limited"), config: authoredRates },
      { additionalProperties: false, description: "Authored source-limited moisture forcing." }
    ),
  ],
});

const HydrologyDrynessKnobSchema = Type.Union(
  [Type.Literal("wet"), Type.Literal("mix"), Type.Literal("dry")],
  {
    default: "mix",
    description:
      "Global moisture availability preset (wet/mix/dry). Used to bias climate generation; does not directly tune canonical drainage routing or Hydrology river classification thresholds.",
  }
);

const HydrologyTemperatureKnobSchema = Type.Union(
  [Type.Literal("cold"), Type.Literal("temperate"), Type.Literal("hot")],
  {
    default: "temperate",
    description:
      "Global thermal preset (cold/temperate/hot). Used as a bias over the default temperature regime; influences cryosphere and marine supply response.",
  }
);

const HydrologySeasonalityKnobSchema = Type.Union(
  [Type.Literal("low"), Type.Literal("normal"), Type.Literal("high")],
  {
    default: "normal",
    description:
      "Seasonal cycle posture (low/normal/high). Applies as a deterministic transform over baseline climate parameters and published annual amplitude fields.",
  }
);

const HydrologyOceanCouplingKnobSchema = Type.Union(
  [Type.Literal("off"), Type.Literal("simple"), Type.Literal("earthlike")],
  {
    default: "earthlike",
    description:
      "Ocean influence preset (off/simple/earthlike). Applies as a deterministic transform over winds and currents upstream of marine supply.",
  }
);

const knobsSchema = Type.Object(
  {
    /**
     * Global moisture availability bias (not regional).
     *
     * Stage scope:
     * - Transforms marine supply once only.
     * - Must not change canonical drainage routing truth or Hydrology river classification knobs.
     */
    dryness: HydrologyDrynessKnobSchema,
    /**
     * Global thermal bias.
     *
     * Stage scope:
     * - Transforms baseline temperature regime and prescribed marine supply inputs.
     * - Must not implement “compat” behavior; use semantic public controls for exact numeric control.
     */
    temperature: HydrologyTemperatureKnobSchema,
    /**
     * Seasonal cycle posture.
     *
     * Stage scope:
     * - Transforms the decorrelated wind-weather budget.
     * - Transforms the annual amplitude posture (mode count / axial tilt biases).
     */
    seasonality: HydrologySeasonalityKnobSchema,
    /**
     * Ocean coupling posture.
     *
     * Stage scope:
     * - Transforms winds and currents deterministically.
     */
    oceanCoupling: HydrologyOceanCouplingKnobSchema,
  },
  {
    description:
      "Hydrology climate-baseline knobs (dryness/temperature/seasonality/oceanCoupling). Knobs apply after defaulted climate controls as deterministic transforms.",
  }
);

/**
 * Publishes one shared baseline climate and wind vintage under the authored
 * moisture, temperature, seasonality, and ocean controls.
 */
export default createStage({
  id: "hydrology-climate-baseline",
  knobsSchema,
  public: Type.Object({
    "climate-baseline": Type.With(baseline, {
      properties: { ...baseline.properties, computeMoistureForcing: authoredMoisture },
    }),
  }, { additionalProperties: false }),
  compile: ({ config, knobs }) => {
    const climate = config["climate-baseline"];
    const forcing = climate.computeMoistureForcing;
    return {
      "climate-baseline": {
        ...climate,
        computeMoistureForcing: {
          ...forcing,
          config: {
            ...forcing.config,
            wetnessScale: forcing.config.wetnessScale * HYDROLOGY_DRYNESS_WETNESS_SCALE[knobs.dryness],
          },
        },
      },
    };
  },
  steps: orderStandardStageSteps("hydrology-climate-baseline", {
    "climate-baseline": ClimateBaselineStep,
  }),
});
