import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { getCiv7StandardMapSizePreset } from "@civ7/map-policy";
import {
  createMapCatalog,
  createMapHeadlessAdapter,
  type MapHostSetup,
} from "@civ7/mapgen-catalog/factory";
import type { TraceEvent } from "@civ7/mapgen-core";
import { type Cell, map } from "@civ7/mapgen-game";
import { buildMapProgram } from "@civ7/mapgen-game/compiler";
import { buildMapModFilePlan } from "@civ7/mapgen-game/registration";
import definition, { mapCatalogEntry, windward } from "../fixtures/windward.js";

import staged, { core, growWindward } from "../fixtures/windward-staged.js";

const catalog = createMapCatalog([mapCatalogEntry]);
const large = getCiv7StandardMapSizePreset("MAPSIZE_LARGE");
const bounds = { topLatitude: 65, bottomLatitude: -65 };
const players = Array.from({ length: large.defaultPlayers }, (_, i) => i);
const facts = {
  mapSeed: 0,
  gameSeed: -7,
  mapSizeId: large.id,
  dimensions: large.dimensions,
  latitudeBounds: bounds,
  aliveMajorPlayerIds: players,
  options: { map: {}, game: {}, player: players.map((playerId) => ({ playerId, options: {} })) },
} satisfies MapHostSetup;

test("only a new preset can fill in the wind direction", async () => {
  const entry = catalog.get("windward");
  const loaded = await entry.load();
  expect(loaded).toBe(definition);
  expect(entry.defaultCanonicalConfig).toMatchObject({
    config: { wind: "west" },
    latitudeBounds: bounds,
  });
  const east = catalog.choice("windward-east");
  expect(east).toMatchObject({
    recipe: "windward",
    config: { wind: "east" },
    latitudeBounds: bounds,
  });
  const imported = catalog.admit(JSON.parse(JSON.stringify(east)));
  const selected = loaded.select(imported);
  expect(selected.envelope).toEqual(east);
  expect(() =>
    selected.compile({ ...facts, latitudeBounds: { topLatitude: 80, bottomLatitude: -80 } })
  ).toThrow(/latitude/i);
  for (const config of [{}, { wind: "north" }, { wind: "east", anchor: "auto" }]) {
    const invalid = { ...east, config };
    expect(() => catalog.admit(invalid)).toThrow();
    expect(() => loaded.select(invalid)).toThrow();
  }
  expect(() => catalog.admit({ ...east, recipe: "unknown" })).toThrow();
  const inverted = { ...east, latitudeBounds: { topLatitude: -65, bottomLatitude: 65 } };
  expect(() => catalog.admit(inverted)).toThrow();
  expect(() => loaded.select(inverted)).toThrow();
  const steps = entry.uiMeta.stages.flatMap((stage) => stage.steps);
  expect(steps.filter((step) => step.settingsPaths.length)).toMatchObject([
    { stepId: "rain-shadow", settingsPaths: [["wind"]] },
  ]);
});

test("copying a real recipe cannot authorize a substitute compiler", () => {
  const metadata = {
    id: "test-ridge",
    name: "Ridge",
    description: "Wind over the ridge",
    authors: "Test",
    latitudeBounds: bounds,
    sortIndex: 1,
  };
  const genuine = map({ ...metadata, recipe: windward });
  const selected = genuine.select();
  expect(selected.envelope.config).toEqual({ wind: "west" });
  const replay = selected.compile(facts);
  let called = false;
  const copy = {
    ...windward,
    compile() {
      called = true;
      return replay;
    },
  };
  // A JavaScript caller can copy every public property, including real Core metadata.
  expect(() => map({ ...metadata, recipe: copy })).toThrow(/Core recipe binding/);
  expect(called).toBe(false);
});

function assertWindward(value: unknown): asserts value is typeof definition {
  expect(value).toBe(definition);
}

async function observe(id: string, mode: "sync" | "async", mapSeed = 0) {
  const file = catalog.admit(JSON.parse(JSON.stringify(catalog.choice(id))));
  const loaded: unknown = await catalog.get(file.recipe).load();
  assertWindward(loaded);
  const product = loaded.select(file);
  return readWorld(product.compile({ ...facts, mapSeed }), windward.core, mode, mapSeed);
}

async function readWorld(
  program: ReturnType<typeof windward.compile> | ReturnType<typeof staged.recipe.compile>,
  owner: typeof windward.core | typeof core,
  mode: "sync" | "async",
  mapSeed: number
) {
  // A copied fingerprint alone cannot establish which Core registry owns the plan.
  const evidence = program.inspect();
  expect(evidence).toEqual(owner.inspectPlan(program.plan));
  const { planFingerprint, initialSetup } = evidence;
  expect(initialSetup.value).toMatchObject({
    mapSeed,
    dimensions: large.dimensions,
    latitudeBounds: bounds,
  });
  const adapter = createMapHeadlessAdapter({ ...facts, mapSeed });
  const events: TraceEvent[] = [];
  const effects: Cell[][] = [];
  const layers: unknown[] = [];
  const failures: unknown[] = [];
  const order: string[] = [];
  const options: NonNullable<Parameters<typeof program.run>[1]> = {
    trace: {
      config: {},
      sink: {
        emit(event) {
          events.push(event);
          if (event.kind === "step.start" || event.kind === "step.finish")
            order.push(event.kind + " " + event.stepId);
          else if (event.kind !== "step.event") order.push(event.kind);
        },
      },
    },
    facets: {
      viz(projections) {
        for (const layer of projections) {
          if (layer.kind === "grid" && layer.dataTypeKey === "windward.rain")
            layers.push({
              format: layer.field.format,
              domain: layer.field.valueSpec?.domain,
              values: Array.from(layer.field.values),
            });
        }
      },
      onError(failure) {
        failures.push(failure);
      },
    },
    applyEffect(proposal) {
      order.push("projection");
      effects.push(
        Array.from({ length: large.dimensions.width * large.dimensions.height }, (_, i) =>
          proposal.cell(i)
        )
      );
    },
  };
  const world =
    mode === "sync" ? program.run(adapter, options) : await program.runAsync(adapter, options);
  expect(order).toEqual([
    "run.start",
    "step.start windward.windward.atmosphere.uplift",
    "step.finish windward.windward.atmosphere.uplift",
    "step.start windward.windward.atmosphere.rain-shadow",
    "step.finish windward.windward.atmosphere.rain-shadow",
    "step.start windward.windward.effects.realize-map",
    "projection",
    "step.finish windward.windward.effects.realize-map",
    "run.finish",
  ]);
  expect(events.at(-1)).toMatchObject({ kind: "run.finish", success: true });
  expect(new Set(events.map((event) => event.runId)).size).toBe(1);
  expect(new Set(events.map((event) => event.planFingerprint))).toEqual(new Set([planFingerprint]));
  expect(adapter.readExecutionEvidence().unavailable).toEqual([]);
  expect(failures).toEqual([]);
  const rain = Array.from(world.rain.water);
  expect(layers).toEqual([
    { format: "u8", domain: { kind: "explicit", min: 0, max: 200 }, values: rain },
  ]);
  expect(effects.map((cells) => cells.map((cell) => cell.rain))).toEqual([rain]);
  return {
    planFingerprint,
    height: Array.from(world.ridge.height),
    cells: effects[0],
    rain,
    slopes: [12, 36].map((x) => rain[30 * large.dimensions.width + x]),
  };
}

test("wind reverses the rain shadow on a fixed ridge through one ordered Core execution", async () => {
  const west = await observe("windward", "sync");
  const east = await observe("windward-east", "async");
  expect(west.slopes).toEqual([28, 0]);
  expect(east.slopes).toEqual([0, 65]);
  expect(east.height).toEqual(west.height);
  expect(east.planFingerprint).not.toBe(west.planFingerprint);
  const reroll = await observe("windward", "sync", -7);
  expect(reroll.height).not.toEqual(west.height);
  expect(await observe("windward", "async")).toEqual(west);
});

type Settings = typeof staged.recipe.defaults;

async function observeStages(settings: Settings, mode: "sync" | "async", mapSeed = 0) {
  const file = staged.preset({}, settings);
  const selection = staged.select(JSON.parse(JSON.stringify(file)));
  const program = selection.compile({ ...facts, mapSeed });
  const resolved = program.plan.nodes[1].config;
  const world = await readWorld(program, core, mode, mapSeed);
  return { resolved, world };
}

test("promoting rain to an operation preserves every ridge, layer and proposed cell", async () => {
  const { atmosphere } = staged.recipe.defaults;
  expect(staged.recipe.settingsPaths("windward.windward.atmosphere.rain-shadow")).toEqual([
    ["atmosphere", "rain-shadow"],
  ]);
  expect(staged.recipe.settingsPaths("windward.windward.effects.realize-map")).toEqual([]);
  for (const seed of [0, -7, 2147483647]) {
    for (const wind of ["west", "east"] as const) {
      const settings = {
        ...staged.recipe.defaults,
        atmosphere: { ...atmosphere, "rain-shadow": { ...atmosphere["rain-shadow"], wind } },
      };
      const { world } = await observeStages(settings, "async", seed);
      const before = await observe(wind === "west" ? "windward" : "windward-east", "sync", seed);
      // The new strategy selection is real plan data even when the numbers are identical.
      expect(world.planFingerprint).not.toBe(before.planFingerprint);
      expect(world).toEqual({ ...before, planFingerprint: world.planFingerprint });
    }
  }
});

test("a stage knob changes two rates; equivalent exact settings give one plan and one world", async () => {
  const defaults = staged.recipe.defaults;
  const atmosphere = defaults.atmosphere;
  const direct = atmosphere["rain-shadow"];
  const edited = {
    ...defaults,
    atmosphere: { ...atmosphere, knobs: { persistence: 2 } },
  };
  const exact = {
    ...direct,
    rainfall: { strategy: "prevailing", config: { base: 0.045, lift: 0.37 } },
  } as const;
  const original = await observeStages(defaults, "sync");
  const changed = await observeStages(edited, "sync");
  expect(original.resolved).toEqual(direct);
  expect(changed.resolved).toEqual(exact);
  expect(changed.world.height).toEqual(original.world.height);
  expect(changed.world.rain).not.toEqual(original.world.rain);
  expect(changed.world.planFingerprint).not.toBe(original.world.planFingerprint);
  const manual = { ...defaults, atmosphere: { ...atmosphere, "rain-shadow": exact } };
  expect(await observeStages(manual, "async")).toEqual(changed);
  expect(await observeStages(edited, "async")).toEqual(changed);
  expect(edited.atmosphere["rain-shadow"].rainfall.config).toEqual({ base: 0.09, lift: 0.74 });
});

test("the selected strategy mixes both winds, without changing the ridge", async () => {
  const defaults = staged.recipe.defaults;
  const { atmosphere } = defaults;
  const direct = atmosphere["rain-shadow"];
  const west = await observe("windward", "sync");
  const east = await observe("windward-east", "sync");
  const seasonal = {
    strategy: "seasonal",
    config: { ...direct.rainfall.config, reverseShare: 0.25 },
  } as const;
  const { world } = await observeStages(
    {
      ...defaults,
      atmosphere: { ...atmosphere, "rain-shadow": { ...direct, rainfall: seasonal } },
    },
    "sync"
  );
  expect(world.height).toEqual(west.height);
  expect(world.rain).toEqual(west.rain.map((v, i) => Math.round(0.75 * v + 0.25 * east.rain[i])));
  expect(world.rain).not.toEqual(west.rain);
  expect(world.rain).not.toEqual(east.rain);
});

test("complete staged files cannot quietly gain defaults or foreign settings", () => {
  const file = staged.preset();
  const defaults = staged.recipe.defaults;
  const { atmosphere } = defaults;
  const direct = atmosphere["rain-shadow"];
  const rainfall = direct.rainfall;
  const drift = [
    { ...atmosphere, knobs: {} },
    { ...atmosphere, knobs: { persistence: 0 } },
    ...[
      { ...direct, wind: "north" },
      { ...direct, anchor: "auto" },
      { ...direct, rainfall: { ...rainfall, strategy: "seasonal" } },
      { ...direct, rainfall: { ...rainfall, config: { base: 0.09 } } },
      { ...direct, rainfall: { ...rainfall, config: { ...rainfall.config, lift: 1.01 } } },
      { ...direct, rainfall: { ...rainfall, config: { ...rainfall.config, reverseShare: 0.1 } } },
    ].map((shadow) => ({ ...atmosphere, "rain-shadow": shadow })),
  ];
  expect(staged.select(file).settings).toEqual(defaults);
  for (const invalid of drift) {
    const config = { ...defaults, atmosphere: invalid };
    expect(() => staged.select({ ...file, config })).toThrow();
  }
  expect(() => staged.select(definition.preset())).toThrow();
  expect(() => definition.select(file)).toThrow();
});

test("a failed bound strategy stops rain-shadow before projection", () => {
  const sequence: string[] = [];
  const failure = growWindward({
    run() {
      sequence.push("strategy");
      throw new Error("rainfall failed");
    },
  });
  const program = failure.definition.select().compile(facts);
  expect(() =>
    program.run(createMapHeadlessAdapter(facts), {
      trace: {
        config: {},
        sink: {
          emit(event) {
            if (event.kind === "step.start") sequence.push(event.stepId);
            if (event.kind === "run.finish") sequence.push("finished:" + event.success);
          },
        },
      },
      applyEffect() {
        sequence.push("write");
      },
    })
  ).toThrow(/rainfall failed/);
  expect(sequence).toEqual([
    "windward.windward.atmosphere.uplift",
    "windward.windward.atmosphere.rain-shadow",
    "strategy",
    "finished:false",
  ]);
});

test("a failing projection cannot be retried or reported as a completed map", () => {
  const product = definition.select(catalog.choice("windward-east"));
  const program = product.compile(facts);
  const finishes: boolean[] = [];
  const writes: number[] = [];
  expect(() =>
    program.run(createMapHeadlessAdapter(facts), {
      trace: {
        config: {},
        sink: {
          emit(event) {
            if (event.kind === "run.finish") finishes.push(event.success);
          },
        },
      },
      applyEffect(proposal) {
        writes.push(proposal.cell(30 * large.dimensions.width + 36).rain);
        throw new Error("Projection stopped after the first write");
      },
    })
  ).toThrow(/Projection stopped/);
  expect(writes).toEqual([65]);
  expect(finishes).toEqual([false]);
});

test.each(["windward", "windward-staged"])(
  "%s packages its selection without shipped recipes or the headless adapter",
  async (entry) => {
    const root = resolve(import.meta.dir, "../..");
    const product =
      entry === "windward"
        ? (await catalog.get("windward").load()).select(catalog.choice("windward-east"))
        : staged.select(
            staged.preset(
              { id: "windward-east" },
              {
                atmosphere: {
                  ...staged.recipe.defaults.atmosphere,
                  "rain-shadow": {
                    ...staged.recipe.defaults.atmosphere["rain-shadow"],
                    wind: "east",
                  },
                },
              }
            )
          );
    const file = product.envelope;
    const program = await buildMapProgram({
      root,
      entryPoint: "windward-entry",
      plugins: [
        {
          name: "windward-entry",
          setup(build) {
            build.onResolve({ filter: /^windward-entry$/ }, () => ({
              path: "windward-entry",
              namespace: "fixture",
            }));
            build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
              resolveDir: root,
              contents: `
              import definition from "./test/fixtures/${entry}.js";
              import { register } from "@civ7/mapgen-game/loader";
              register(definition.select(${JSON.stringify(file)}));
            `,
            }));
          },
        },
      ],
    });
    const sources = Object.entries(program.inputs)
      .filter(([, input]) => input.bytesInOutput > 0)
      .map(([path]) => path.replaceAll("\\", "/"));
    expect(sources.some((path) => path.endsWith(`fixtures/${entry}.ts`))).toBe(true);
    expect(sources.filter((path) => /swooper-physics|orison-heartlands/.test(path))).toEqual([]);
    expect(
      sources.filter((path) =>
        /mapgen-cartography|mapgen-studio|\/(editor|forecast)\.[cm]?[jt]sx?$/.test(path)
      )
    ).toEqual([]);
    // The compiler may read the adapter barrel. Only code retained in the native script matters.
    for (const symbol of ["DEFAULT_PLOT_EFFECT_TYPES", "createHeadlessAdapter"]) {
      expect(program.text.includes(symbol), `Unexpected ${symbol} in native script`).toBe(false);
    }
    const input = {
      module: {
        id: "windward-example",
        version: 1,
        properties: {
          name: "Windward",
          authors: "Test",
          description: "Rain shadow",
          package: "Mod",
        },
        dependencies: [{ id: "base-standard", title: "LOC_MODULE_BASE_STANDARD_NAME" }],
      },
      maps: [{ product, program: program.text }],
    } as const;
    const plan = buildMapModFilePlan(input);
    expect(() =>
      buildMapModFilePlan({ ...input, maps: [{ product: { ...product }, program: program.text }] })
    ).toThrow(/selected map product/);
    const scriptPath = "maps/windward-east.js";
    const mapScript = "{windward-example}/" + scriptPath;
    expect(plan.registrations).toMatchObject([{ id: "windward-east", scriptPath, mapScript }]);
    expect(plan.files.find((file) => file.relativePath === scriptPath)?.content).toBe(program.text);
    expect(plan.files.find((file) => file.relativePath === "config.xml")?.content).toContain(
      mapScript
    );
  }
);
