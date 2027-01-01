import {
  bindRecipe,
  createEffectStage,
  createOp,
  createRecipe,
  createStage,
  createStep,
  createStrategy,
  defineOp,
  defineStep,
  defineStrategy,
  type StrategyImplFor,
  Type,
  TypedArraySchemas,
} from "@civ7/mapgen-core/authoring";
import { map } from "@civ7/mapgen-game";
import {
  fields,
  metadata,
  propose,
  rainLayer,
  referenceRates,
  ridge,
  windOrigin,
  windRain,
} from "./windward-fields.js";

// A pure operation gets the input dimensions explicitly, not a map context.
const rates = Type.Object({
  base: Type.Number({ minimum: 0, maximum: 1, default: referenceRates.base }),
  lift: Type.Number({ minimum: 0, maximum: 1, default: referenceRates.lift }),
});
const rainfall = defineOp({
  id: "windward/climate/rainfall",
  kind: "compute",
  input: Type.Object({
    width: Type.Integer({ minimum: 1 }),
    height: Type.Integer({ minimum: 1 }),
    heights: TypedArraySchemas.f32(),
    wind: windOrigin,
  }),
  output: fields.rain.schema,
  defaultStrategy: "prevailing",
  strategies: [
    defineStrategy({ id: "prevailing", config: rates }),
    defineStrategy({
      id: "seasonal",
      config: Type.Object({
        ...rates.properties,
        reverseShare: Type.Number({ minimum: 0, maximum: 1, default: 0.25 }),
      }),
    }),
  ],
});

const prevailing: StrategyImplFor<typeof rainfall, "prevailing"> = {
  run: ({ heights, width, wind }, config) => ({ water: windRain(heights, width, wind, config) }),
};
const seasonal = createStrategy(rainfall, rainfall.strategies.seasonal, {
  run({ heights, width, wind }, config) {
    const summer = windRain(heights, width, wind, config);
    const winter = windRain(heights, width, wind === "west" ? "east" : "west", config);
    return {
      water: summer.map((wet, i) => Math.round(wet + (winter[i] - wet) * config.reverseShare)),
    };
  },
});

const shadow = createStep(
  defineStep({
    id: "rain-shadow",
    requires: [fields.ridge],
    provides: [fields.rain],
    schema: Type.Object({ wind: windOrigin }),
    ops: { rainfall },
  }),
  {
    run({ setup }, config, ops, { artifacts }) {
      const heights = artifacts.ridge.read().height;
      return artifacts.rain.publish(
        ops.rainfall({ ...setup.dimensions, heights, wind: config.wind }, config.rainfall)
      );
    },
    viz: rainLayer,
  }
);

const atmosphere = createStage({
  id: "atmosphere",
  steps: [ridge, shadow],
  public: Type.Object({ "rain-shadow": shadow.contract.schema }),
  knobsSchema: Type.Object({
    persistence: Type.Number({ title: "Cloud lifetime", minimum: 1, maximum: 4, default: 1 }),
  }),
  compile({ config, knobs }) {
    const { wind, rainfall } = config["rain-shadow"];
    const { base, lift } = rainfall.config;
    // Longer-lived clouds shed less moisture to both background rain and uplift.
    const scaled = { base: base / knobs.persistence, lift: lift / knobs.persistence };
    return {
      "rain-shadow": {
        wind,
        rainfall: { ...rainfall, config: { ...rainfall.config, ...scaled } },
      },
    };
  },
});

const effects = createEffectStage(fields, propose);

export function growWindward(implementation = prevailing) {
  const operation = createOp(rainfall, {
    strategies: [
      createStrategy(rainfall, rainfall.strategies.prevailing, implementation),
      seasonal,
    ],
  });
  const core = createRecipe({
    id: metadata.id,
    namespace: metadata.id,
    stages: [atmosphere, effects],
    operations: { [operation.id]: operation },
  });
  return { core, definition: map({ ...metadata, recipe: bindRecipe(core, fields) }) };
}

const { core, definition } = growWindward();

export { core };
export default definition;
