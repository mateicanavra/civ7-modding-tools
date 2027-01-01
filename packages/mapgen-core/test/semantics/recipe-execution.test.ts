import { describe, expect, it } from "bun:test";
import { createMockAdapter } from "@civ7/adapter/testing";
import {
  admitMapSetup,
  createMapContext,
  type MapSetup,
  type StepFacetSinks,
} from "@civ7/mapgen-core";
import {
  createOp,
  createRecipe,
  createStage,
  createStep,
  createStrategy,
  defineOp,
  defineStep,
  defineStrategy,
  deriveRecipeConfigSchema,
  grids,
  readArtifact,
  recipe,
  step,
} from "@civ7/mapgen-core/authoring";
import { Type } from "typebox";
import { Value } from "typebox/value";

const baseSetup = admitMapSetup({
  mapSeed: 1,
  dimensions: { width: 8, height: 6 },
  latitudeBounds: { topLatitude: 90, bottomLatitude: -90 },
});
const EmptyKnobsSchema = Type.Object({}, { additionalProperties: false });

describe("authoring: hello recipe compile/execute", () => {
  it("compiles and executes a minimal recipe module", () => {
    const executions: string[] = [];
    const helloContract = defineStep({
      id: "hello",
      requires: [],
      provides: [],
    });
    const helloStep = createStep(helloContract, {
      run: () => {
        executions.push("hello");
      },
    });

    const helloStage = createStage({
      id: "foundation",
      knobsSchema: EmptyKnobsSchema,
      steps: [helloStep],
    });

    const recipe = createRecipe({
      id: "hello",
      namespace: "test",
      stages: [helloStage],
      operations: {},
    });

    const adapter = createMockAdapter({ width: 8, height: 6, mapSizeId: 1 });
    const ctx = createMapContext({ setup: baseSetup, adapter });

    const plan = recipe.compile(baseSetup, { foundation: { knobs: {} } });
    expect(plan.nodes).toHaveLength(1);
    expect(plan.nodes[0]?.stepId).toContain("hello");

    recipe.execute(ctx, plan);
    expect(executions).toContain("hello");
  });

  it("executes an exact plan without renormalizing and run compiles only once", async () => {
    const observedSeeds: number[] = [];
    let normalizationCount = 0;
    const contract = defineStep({
      id: "observe-seed",
      requires: [],
      provides: [],
      schema: Type.Object({ seed: Type.Number({ default: 0 }) }, { additionalProperties: false }),
    });
    const step = createStep(contract, {
      normalize: (_config, { setup }) => {
        normalizationCount += 1;
        return { seed: (setup as MapSetup).mapSeed };
      },
      run: (_context, config) => {
        observedSeeds.push(config.seed);
      },
    });
    const stage = createStage({
      id: "foundation",
      knobsSchema: EmptyKnobsSchema,
      steps: [step],
    });
    const recipe = createRecipe({
      id: "setup-authority",
      namespace: "test",
      stages: [stage],
      operations: {},
    });
    const setup = admitMapSetup({ ...baseSetup, mapSeed: 444 });
    const adapter = createMockAdapter({ width: 8, height: 6, mapSizeId: 1 });
    const context = createMapContext({ setup, adapter });
    const config = { foundation: { knobs: {}, "observe-seed": { seed: 0 } } };
    const plan = recipe.compile(setup, config);

    expect(normalizationCount).toBe(1);
    recipe.execute(context, plan);
    expect(normalizationCount).toBe(1);
    recipe.run(createMapContext({ setup, adapter }), config);

    expect(normalizationCount).toBe(2);
    expect(observedSeeds).toEqual([444, 444]);

    const equalSetup = admitMapSetup({ ...setup });
    const mismatchedContext = createMapContext({ setup: equalSetup, adapter });
    expect(() => recipe.execute(mismatchedContext, plan)).toThrow(
      "Pipeline context setup must be the exact admitted setup retained by the execution plan."
    );

    let forgedPropertyReads = 0;
    const forged = Object.defineProperties(
      {},
      {
        setup: {
          get: () => {
            forgedPropertyReads += 1;
            return setup;
          },
        },
        nodes: {
          get: () => {
            forgedPropertyReads += 1;
            return [];
          },
        },
      }
    ) as typeof plan;
    expect(() => recipe.execute(context, forged)).toThrow(
      "authentic execution plan returned by compileExecutionPlan"
    );
    await expect(recipe.executeAsync(context, forged)).rejects.toThrow(
      "authentic execution plan returned by compileExecutionPlan"
    );
    expect(forgedPropertyReads).toBe(0);
  });

  it("binds step-declared ops and compiles op defaults/normalization", () => {
    const executions: string[] = [];
    const contract = defineOp({
      kind: "plan",
      id: "test/ops/tree-plan",
      input: Type.Object({}, { additionalProperties: false }),
      output: Type.Object({ ok: Type.Boolean() }, { additionalProperties: false }),
      strategies: [
        defineStrategy({
          id: "configured",
          config: Type.Object(
            { enabled: Type.Boolean({ default: true }) },
            { additionalProperties: false }
          ),
        }),
      ],
    });

    const treePlan = createOp(contract, {
      strategies: [
        createStrategy(contract, contract.strategies.configured, {
          normalize: (config) => ({ ...config, enabled: false }),
          run: (_input, config) => ({ ok: config.enabled }),
        }),
      ],
    });

    const stepContract = defineStep({
      id: "use-op",
      requires: [],
      provides: [],
      ops: {
        trees: contract,
      },
    });

    const step = createStep(stepContract, {
      run: (_context, config, ops) => {
        const result = ops.trees({}, config.trees);
        executions.push(`trees:${result.ok}`);
      },
    });

    const stage = createStage({
      id: "foundation",
      knobsSchema: EmptyKnobsSchema,
      steps: [step],
    });

    const recipe = createRecipe({
      id: "ops",
      namespace: "test",
      stages: [stage],
      operations: { [treePlan.id]: treePlan },
    });

    const adapter = createMockAdapter({ width: 8, height: 6, mapSizeId: 1 });
    const ctx = createMapContext({ setup: baseSetup, adapter });

    const configSchema = Type.Object(
      {
        foundation: Type.Object(
          {
            knobs: EmptyKnobsSchema,
            "use-op": Type.With(stepContract.schema, {
              description:
                'Author-facing configuration for the "use-op" step in the "foundation" recipe stage.',
            }),
          },
          {
            additionalProperties: false,
            description: 'Author-facing configuration for the "foundation" recipe stage.',
          }
        ),
      },
      { additionalProperties: false }
    );
    expect(deriveRecipeConfigSchema([stage])).toEqual(configSchema);
    const config = Value.Create(configSchema);
    const plan = recipe.compile(baseSetup, config);
    expect(plan.nodes[0]?.config).toEqual({
      trees: { strategy: "configured", config: { enabled: false } },
    });

    recipe.run(ctx, config);
    expect(executions).toContain("trees:false");
  });

  it("threads step facet sinks through synchronous and asynchronous recipe runs", async () => {
    const facetContract = defineStep({
      id: "facet-output",
      requires: [],
      provides: [],
      schema: Type.Object({ score: Type.Number({ default: 0 }) }, { additionalProperties: false }),
    });
    const facetStep = createStep(facetContract, {
      run: (_context, config) => ({ score: config.score }),
      metrics: ({ observation }) => ({ score: observation.score }),
      viz: () => [],
    });
    const stage = createStage({
      id: "foundation",
      knobsSchema: EmptyKnobsSchema,
      steps: [facetStep],
    });
    const recipe = createRecipe({
      id: "facets",
      namespace: "test",
      stages: [stage],
      operations: {},
    });
    const adapter = createMockAdapter({ width: 8, height: 6, mapSizeId: 1 });
    const syncContext = createMapContext({ setup: baseSetup, adapter });
    const asyncContext = createMapContext({ setup: baseSetup, adapter });
    const config = { foundation: { knobs: {}, "facet-output": { score: 4 } } };
    const emitted: string[] = [];
    const facets = {
      metrics: (projection: Readonly<Record<string, unknown>>) => {
        emitted.push(`metrics:${String(projection.score)}`);
        return undefined;
      },
      viz: (projections: readonly unknown[]) => {
        emitted.push(`viz:${projections.length}`);
        return undefined;
      },
    } satisfies StepFacetSinks;

    const plan = recipe.compile(baseSetup, config);
    recipe.execute(syncContext, plan, { trace: null, facets });
    await recipe.executeAsync(asyncContext, plan, { trace: null, facets });

    expect(emitted).toEqual(["metrics:4", "viz:0", "metrics:4", "viz:0"]);
  });
});

describe("single-output models compose as Core steps", () => {
  const grid = grids("climate");
  const height = grid("relief", { z: "f32" });
  const ridge = step("ridge", {
    output: height,
    controls: { uplift: Type.Number({ default: 2, minimum: 0 }) },
    run: ({ setup, settings }) => ({
      z: new Float32Array(setup.dimensions.width * setup.dimensions.height).fill(settings.uplift),
    }),
  });
  const cloud = step("cloud", {
    from: [ridge],
    controls: { vapor: Type.Number({ default: 4, minimum: 0 }) },
    output: grid("clouds", { water: "f32" }),
    run: ({ inputs, settings }) => ({
      water: Float32Array.from(inputs.relief.z, (z) => z * settings.vapor),
    }),
    metrics: ({ observation }) => ({ peak: observation.water[0] }),
  });
  const weather = recipe("weather", { foundation: [ridge], atmosphere: [cloud] });
  const adapter = () => createMockAdapter({ ...baseSetup.dimensions, mapSizeId: 1 });

  it("separates creating a preset from admitting complete JSON and uses the native plan", () => {
    const settings = weather.resolve({ vapor: 5 });
    expect(weather.defaults).toEqual({ uplift: 2, vapor: 4 });
    expect(settings).toEqual({ uplift: 2, vapor: 5 });
    const imported = weather.admit(JSON.parse(JSON.stringify(settings)));
    expect(Object.isFrozen(imported)).toBe(true);
    const program = weather.compile(baseSetup, imported);
    const same = weather.core.compile(baseSetup, {
      foundation: { ridge: { uplift: 2 } },
      atmosphere: { cloud: { vapor: 5 } },
    });
    expect(program.inspect()).toEqual(weather.core.inspectPlan(same));
    expect(weather.stages[0].steps[0]).toBe(ridge);
    expect(weather.graph().edges).toHaveLength(1);
    expect(weather.affectedBy("uplift")).toHaveLength(2);
    expect(weather.affectedBy("vapor")).toHaveLength(1);
    const measurements: unknown[] = [];
    const result = program.run(adapter(), {
      facets: {
        metrics(value) {
          measurements.push(value);
        },
      },
    });
    expect(result.clouds.water[0]).toBe(10);
    expect(measurements).toEqual([{ peak: 10 }]);
    for (const bad of [
      undefined,
      { vapor: 5 },
      { ...settings, vapor: "5" },
      { ...settings, extra: true },
      { ...settings, vapor: -1 },
      { ...settings, vapor: NaN },
    ]) {
      expect(() => weather.admit(bad)).toThrow();
      expect(() => weather.compile(baseSetup, bad as typeof settings)).toThrow();
    }
  });

  it("does not silently drop explicit capabilities from a spread or JavaScript definition", () => {
    for (const key of [
      "ops",
      "engine",
      "initialSetup",
      "normalize",
      "provides",
      "requires",
      "typo",
    ]) {
      const extra = { [key]: {} };
      expect(() =>
        step("invalid", { output: height, run: () => ({ z: new Float32Array(48) }), ...extra })
      ).toThrow(new RegExp(key + ".*defineStep.*createStep"));
    }
  });

  it("can run the same plan asynchronously or synchronously after cancellation", async () => {
    const program = weather.compile(baseSetup);
    await expect(program.runAsync(adapter(), { abortSignal: { aborted: true } })).rejects.toThrow();
    const asyncWorld = await program.runAsync(adapter(), {
      yieldToEventLoop: true,
      yieldFn: async () => {},
    });
    expect(asyncWorld.clouds.water).toEqual(program.run(adapter()).clouds.water);
  });

  it("keeps the same steps when an operation and strategy are composed between them", () => {
    const contract = defineOp({
      id: "test/erosion/lower",
      kind: "plan",
      input: Type.Object({ level: Type.Number() }),
      output: Type.Object({ remaining: Type.Number() }),
      strategies: [
        defineStrategy({
          id: "uniform",
          config: Type.Object({ loss: Type.Number({ default: 1 }) }),
        }),
      ],
    });
    const erode = createOp(contract, {
      strategies: [
        createStrategy(contract, contract.strategies.uniform, {
          run: ({ level }, { loss }) => ({ remaining: level - loss }),
        }),
      ],
    });
    const basin = grid("basin", { z: "f32" });
    const lower = createStep(
      defineStep({
        id: "lower",
        requires: [height],
        provides: [basin],
        ops: { erode: contract },
      }),
      {
        run(_ctx, config, ops, { artifacts }) {
          const { z } = artifacts.relief.read();
          const { remaining } = ops.erode({ level: z[0] }, config.erode);
          artifacts.basin.publish({ z: new Float32Array(z.length).fill(remaining) });
        },
      }
    );
    const remaining = grid("surface", { z: "f32" });
    const survey = step("survey", {
      from: [basin],
      output: remaining,
      run: ({ inputs }) => ({ z: Float32Array.from(inputs.basin.z) }),
    });
    const stage = createStage({
      id: "geology",
      steps: [ridge, lower, survey],
      knobsSchema: Type.Object({ activity: Type.Number({ minimum: 0, maximum: 2, default: 1 }) }),
      public: Type.Object({ ridge: ridge.contract.schema, lower: lower.contract.schema }),
      compile({ knobs, config }) {
        const { erode } = config.lower;
        return {
          ridge: { uplift: config.ridge.uplift * knobs.activity },
          lower: { erode: { ...erode, config: { loss: erode.config.loss * knobs.activity } } },
        };
      },
    });
    const terrain = createRecipe({
      id: "terrain",
      stages: [stage],
      operations: { [erode.id]: erode },
    });
    const config = {
      geology: {
        knobs: { activity: 1 },
        ridge: { uplift: 8 },
        lower: { erode: { strategy: "uniform", config: { loss: 3 } } },
      },
    } as const;
    const ctx = createMapContext({ setup: baseSetup, adapter: adapter() });
    terrain.run(ctx, config);
    expect(readArtifact(ctx, remaining).z[0]).toBe(5);
    const active = { geology: { ...config.geology, knobs: { activity: 2 } } };
    const compiled = terrain.compileConfig(baseSetup, active);
    expect(compiled.geology.ridge.uplift).toBe(16);
    expect(compiled.geology.lower.erode.config.loss).toBe(6);
    expect(terrain.compileConfig(baseSetup, active)).toEqual(compiled);
    expect(active.geology.lower.erode.config.loss).toBe(3);
    expect(active.geology.ridge.uplift).toBe(8);
  });

  it("preserves exact providers, grid cardinality and closed, unambiguous controls", () => {
    const other = step("other", {
      output: grid("relief", { z: "f32" }),
      run: () => ({ z: new Float32Array(1) }),
    });
    expect(() => recipe("mismatch", { one: [other, cloud] })).toThrow(/authority/);
    expect(() => recipe("backwards", { water: [cloud], rock: [ridge] })).toThrow(/earlier/);
    expect(() => recipe("reordered", { rock: [ridge], 1: [cloud] })).toThrow(/earlier/);
    expect(() =>
      recipe("short", { one: [other] })
        .compile(baseSetup)
        .run(adapter())
    ).toThrow();
    const conflict = step("conflict", {
      output: grid("conflict", { z: "u8" }),
      controls: { uplift: Type.Number({ default: 1 }) },
      run: () => ({ z: new Uint8Array(48) }),
    });
    expect(() => recipe("conflict", { one: [ridge, conflict] })).toThrow(/Conflicting controls/);
    let reads = 0;
    const edits = {
      get uplift() {
        reads++;
        return 2;
      },
    };
    expect(() => weather.resolve(edits)).toThrow();
    expect(() => weather.admit(edits)).toThrow();
    expect(() =>
      recipe("dynamic", {
        get one() {
          reads++;
          return [ridge] as const;
        },
      })
    ).toThrow();
    expect(reads).toBe(0);
  });
});
