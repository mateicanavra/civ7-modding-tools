import { expect, it } from "bun:test";
import { createMockAdapter } from "@civ7/adapter/testing";
import { admitMapSetup } from "@civ7/mapgen-core";
import {
  assertRecipeBinding,
  bindRecipe,
  createEffectStage,
  createRecipe,
  createStage,
  createStep,
  defineStep,
  grids,
  recipe,
  step,
  Type,
} from "@civ7/mapgen-core/authoring";

const setup = admitMapSetup({
  mapSeed: -17,
  dimensions: { width: 4, height: 2 },
  latitudeBounds: { topLatitude: 65, bottomLatitude: -65 },
});
const adapter = () => createMockAdapter({ ...setup.dimensions, mapSizeId: 1 });
const grid = grids("binding");
const controls = { gain: Type.Integer({ minimum: 1, default: 2 }) };
const land = grid("land", { height: "u8" });
const uplift = step("uplift", {
  controls,
  output: land,
  run: ({ settings }) => ({ height: new Uint8Array(8).fill(settings.gain) }),
});
const shadow = step("shadow", {
  from: [uplift],
  output: grid("rain", { water: "u8" }),
  controls,
  run: ({ inputs, settings }) => ({
    water: Uint8Array.from(inputs.land.height, (h) => h * settings.gain),
  }),
});

it("requires exact Core authority for registration and declared output selection", () => {
  const stage = createStage({ id: "climate", steps: [uplift, shadow] });
  const core = createRecipe({ id: "test", stages: [stage], operations: {} });
  const binding = bindRecipe(core, { ridge: land });
  assertRecipeBinding(binding);
  expect(() => assertRecipeBinding({ ...binding, compile: () => undefined })).toThrow(
    /Core recipe/
  );
  expect(() => bindRecipe({ ...core })).toThrow(/Core recipe/);
  expect(() => bindRecipe(core, { ridge: grid("land", { height: "u8" }) })).toThrow(/exact recipe/);
  const settings = { climate: { uplift: { gain: 4 }, shadow: { gain: 3 } } };
  const program = binding.compile(setup, settings);
  expect(program.inspect()).toEqual(core.inspectPlan(core.compile(setup, settings)));
  expect(program.run(adapter()).ridge.height[0]).toBe(4);
  expect(() => binding.admit({ gain: 4 })).toThrow();
  expect(() => binding.admit({ climate: { uplift: { gain: 4 } } })).toThrow();
  expect(binding.settingsPaths("test.climate.uplift")).toEqual([["climate", "uplift"]]);
});

it("preserves the same plan and projection when the model grows into authored stages", async () => {
  const inputs = { land, rain: shadow.contract.provides[0] };
  const effect = {
    id: "finish",
    project: ({ rain }: { rain: { water: ArrayLike<number> } }) => rain.water[0],
  };
  const compact = recipe("shore", { climate: [uplift, shadow] }, { effect });
  const climate = createStage({ id: "climate", steps: [uplift, shadow] });
  const finish = createEffectStage(inputs, effect);
  const core = createRecipe({
    id: "shore",
    namespace: "shore",
    stages: [climate, finish],
    operations: {},
  });
  const binding = bindRecipe(core, { ridge: land });
  const program = binding.compile(setup, binding.defaults);
  expect(binding.graph()).toEqual(compact.graph());
  expect(program.inspect()).toEqual(compact.compile(setup).inspect());
  expect(program.inspect()).toEqual(core.inspectPlan(program.plan));
  expect(() => core.inspectPlan(compact.compile(setup).plan)).toThrow();
  const writes: number[] = [];
  const result = await program.runAsync(adapter(), {
    applyEffect: (v) => {
      writes.push(v);
    },
  });
  expect(writes).toEqual([4]);
  expect(Object.keys(result)).toEqual(["ridge"]);
  expect(result.ridge.height[0]).toBe(2);
});

it("admits only exact projection inputs and a single terminal projection", () => {
  const produce = createStage({ id: "base", steps: [uplift] });
  const finish = createEffectStage(
    { ridge: land },
    {
      id: "finish",
      project: ({ ridge }) => ridge.height[0],
    }
  );
  const core = createRecipe({ id: "test", stages: [produce, finish], operations: {} });
  const binding = bindRecipe(core);
  const writes: number[] = [];
  binding.compile(setup, binding.defaults).run(adapter(), {
    applyEffect(v) {
      writes.push(v);
    },
  });
  expect(writes).toEqual([2]);
  const fake = createEffectStage(
    { ridge: grid("land", { height: "u8" }) },
    {
      id: "finish",
      project: ({ ridge }) => ridge.height[0],
    }
  );
  expect(() => createRecipe({ id: "test", stages: [produce, fake], operations: {} })).toThrow(
    /exact authority/
  );
  const later = createStage({ id: "later", steps: [shadow] });
  expect(() =>
    createEffectStage(
      { first: land, other: grid("land", { height: "u8" }) },
      {
        id: "finish",
        project: () => 0,
      }
    )
  ).toThrow(/Ambiguous effect input/);
  expect(() =>
    createRecipe({ id: "test", stages: [produce, finish, later], operations: {} })
  ).toThrow(/terminal/);
  const reused = createStage({ id: "reuse", steps: finish.steps });
  expect(() =>
    createRecipe({ id: "test", stages: [produce, reused, finish], operations: {} })
  ).toThrow(/terminal/);
});

it("copying the projection calculation into an earlier step cannot grant a host write", () => {
  const finish = createEffectStage(
    {},
    {
      id: "finish",
      project: (_world, physical) => physical.mapSeed,
    }
  );
  const earlier = createStep(defineStep({ id: "read", requires: [], provides: [] }), {
    run: finish.steps[0].run,
  });
  const before = createStage({ id: "before", steps: [earlier] });
  const binding = bindRecipe(
    createRecipe({ id: "test", stages: [before, finish], operations: {} })
  );
  const writes: number[] = [];
  binding.compile(setup, binding.defaults).run(adapter(), {
    applyEffect(value) {
      writes.push(value);
    },
  });
  expect(writes).toEqual([-17]);
});

it("projects shared controls once, runs the declared effect in-plan and isolates each run", async () => {
  const calls: string[] = [];
  const model = recipe(
    "coast",
    { climate: [uplift, shadow] },
    {
      effect: {
        id: "finish",
        project(world, physical) {
          calls.push("project");
          expect(physical.mapSeed).toBe(-17);
          return world.rain.water[0];
        },
      },
    }
  );
  assertRecipeBinding(model);
  expect(model.usesPhysicalSetup).toBe(true);
  const nodes = model.graph().stages.flatMap((s) => s.steps);
  expect(nodes.map((n) => model.settingsPaths(n.fullStepId))).toEqual([[["gain"]], [["gain"]], []]);
  expect(nodes[2].artifactRequires.map((a) => a.name)).toEqual(["land", "rain"]);
  expect(() => model.admit({})).toThrow();
  expect(() => model.admit({ gain: 1, foreign: 1 })).toThrow();
  const program = model.compile(setup, model.resolve({ gain: 3 }));
  const result = program.run(adapter(), {
    applyEffect(value) {
      calls.push("apply:" + value);
    },
  });
  expect(result.rain.water[0]).toBe(9);
  expect(calls).toEqual(["project", "apply:9"]);
  expect(() =>
    program.run(adapter(), {
      applyEffect() {
        throw Error("failed write");
      },
    })
  ).toThrow(/failed write/);
  expect((await program.runAsync(adapter())).rain.water[0]).toBe(9);
  expect(calls).toEqual(["project", "apply:9", "project", "project"]);
});

it("refuses pending effects before reporting completion, even for callable thenables", () => {
  let contained = 0;
  const pending = Object.assign(() => undefined, {
    then() {
      contained++;
    },
  });
  const projection = recipe(
    "delayed",
    { climate: [uplift] },
    {
      effect: { id: "finish", project: () => pending },
    }
  );
  let writes = 0;
  expect(() =>
    projection.compile(setup).run(adapter(), {
      applyEffect() {
        writes++;
      },
    })
  ).toThrow(/projection must complete synchronously/);
  expect(writes).toBe(0);
  const model = recipe(
    "direct",
    { climate: [uplift] },
    {
      effect: { id: "finish", project: (world) => world.land.height[0] },
    }
  );
  expect(() =>
    model.compile(setup).run(adapter(), {
      applyEffect() {
        writes++;
        return pending;
      },
    })
  ).toThrow(/sink must complete synchronously/);
  expect(writes).toBe(1);
  expect(contained).toBe(2);
});
