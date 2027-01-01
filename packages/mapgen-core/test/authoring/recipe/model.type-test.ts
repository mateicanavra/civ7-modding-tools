import type { MapSetupInput } from "@civ7/mapgen-core";
import { createRecipe, createStage, grids, recipe, step, Type } from "@civ7/mapgen-core/authoring";

const grid = grids("wind");
const ridge = step("ridge", {
  output: grid("ridge", { z: "f32" }),
  run: () => ({ z: new Float32Array(2) }),
});
const rain = step("rain", {
  from: [ridge],
  output: grid("rain", { water: "u8" }),
  controls: {
    direction: Type.Union([Type.Literal("east"), Type.Literal("west")], { default: "west" }),
    strength: Type.Number({ default: 1 }),
  },
  run({ inputs, settings }) {
    // @ts-expect-error Only selected upstream artifacts can be read.
    inputs.temperature;
    // @ts-expect-error A published field is immutable to its readers.
    inputs.ridge.z.fill(2);
    // @ts-expect-error Settings come only from this step's declared controls.
    settings.uplift;
    return { water: new Uint8Array(inputs.ridge.z.length) };
  },
});
const weather = recipe("wind", { climate: [ridge, rain] });
const stage = createStage({ id: "climate", steps: [ridge, rain] });
const structured = createRecipe({ id: "wind", stages: [stage], operations: {} });
declare const setup: MapSetupInput;
if (false) {
  step("bad", {
    output: grid("bad", { z: "f32" }),
    // @ts-expect-error A grid field retains its concrete constructor.
    run: () => ({ z: new Uint8Array(2) }),
  });
  weather.compile(setup, weather.resolve({ strength: 2 }));
  // @ts-expect-error Only omitting the argument selects the default configuration.
  weather.compile(setup, undefined);
  // @ts-expect-error A patch is not a complete persisted config.
  weather.compile(setup, { strength: 2 });
  // @ts-expect-error Only the specified directions can be selected.
  weather.resolve({ direction: "north" });
  // @ts-expect-error Impact is defined only for a declared control.
  weather.affectedBy("uplift");
  structured.compile(setup, { climate: { rain: weather.defaults } });
  // @ts-expect-error Step controls remain narrow in a structured stage.
  structured.compile(setup, { climate: { rain: { direction: "north", strength: 1 } } });
}
