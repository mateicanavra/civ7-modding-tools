import { expect, test } from "bun:test";
import { MockAdapter } from "@civ7/adapter/testing";
import { admitMapSetup } from "@civ7/mapgen-core";
import { grids, recipe, step, Type } from "@civ7/mapgen-core/authoring";
import {
  createMapHeadlessAdapter,
  type MapHostSetup,
  map,
  mapEffect,
  type Proposal,
} from "@civ7/mapgen-game";
import { buildMapModFilePlan } from "@civ7/mapgen-game/registration";
import { studioDraftSetup, supportsStudioDraftSetup } from "@civ7/mapgen-game/setup";
import { build } from "esbuild";

const latitudeBounds = { topLatitude: 75, bottomLatitude: -70 };
const field = step("climate", {
  controls: { rain: Type.Integer({ default: 2 }), region: Type.Integer({ default: 1 }) },
  output: grids("example")("field", { rain: "u8", region: "u8" }),
  run: ({ settings }) => ({
    rain: new Uint8Array(24).fill(settings.rain),
    region: new Uint8Array(24).fill(settings.region),
  }),
});
const model = recipe(
  "example",
  { weather: [field] },
  {
    effect: mapEffect(({ field }, { mapSeed }) => ({
      cell: (i) => ({
        terrain: "Flat",
        biome: "Plains",
        region: field.region[i],
        elevation: mapSeed,
        rain: field.rain[i],
      }),
    })),
  }
);
const metadata = {
  id: "sample",
  name: "Sample",
  description: "Minimal projection",
  authors: "Test",
  sortIndex: 1,
  latitudeBounds,
};
const definition = map({
  ...metadata,
  recipe: model,
  checkRelease: (settings) => {
    if (settings.rain < 0) throw Error("Unsupported rain");
  },
});

test("copied bindings and products cannot substitute a runner or admission", () => {
  expect(() => map({ ...metadata, recipe: { ...model, admit: () => model.defaults } })).toThrow(
    "Core recipe"
  );
  expect(() =>
    map({
      ...metadata,
      recipe: {
        ...model,
        compile: () => {
          throw Error("invoked");
        },
      },
    })
  ).toThrow("Core recipe");
});

test("plan registers each exact script once in shell and game and refuses path collisions", () => {
  const product = definition.select();
  const second = definition.select(definition.preset({ id: "rain" }));
  const module = { id: "test-pack", version: 1, properties: { name: "Test" } };
  const entry = { product, program: "first();", disabledParameters: ["MapSeaLevel"] };
  const plan = buildMapModFilePlan({
    module,
    maps: [entry, { product: second, program: "second();" }],
  });
  expect(plan.registrations.map((r) => r.mapScript)).toEqual([
    "{test-pack}/maps/sample.js",
    "{test-pack}/maps/rain.js",
  ]);
  const files = Object.fromEntries(plan.files.map((f) => [f.relativePath, f.content]));
  for (const row of plan.registrations) {
    expect(files["config.xml"]).toContain('File="' + row.mapScript + '"');
    expect(files["test-pack.modinfo"]).toContain(row.scriptPath);
    expect(files[row.scriptPath]).toBeTruthy();
  }
  expect(files["config.xml"]).toContain('ConfigurationValue="{test-pack}/maps/sample.js"');
  for (const scriptPath of ["maps/../x.js", "maps/sample.js", "maps/Sample.js"]) {
    expect(() =>
      buildMapModFilePlan({
        module,
        maps: [entry, { product: second, program: "second();", scriptPath }],
      })
    ).toThrow();
  }
  expect(() =>
    buildMapModFilePlan({ module, maps: [{ ...entry, product: { ...product } }] })
  ).toThrow("selected map");
});

test("default selection and a serialized preset share admission and preserve setup", () => {
  const setup = admitMapSetup({ dimensions: { width: 4, height: 6 }, mapSeed: 17, latitudeBounds });
  const adapter = new MockAdapter({ width: 4, height: 6 });
  const results: Proposal[] = [];
  definition
    .select()
    .compile(setup)
    .run(adapter, {
      applyEffect: (result) => {
        results.push(result);
      },
    });
  expect(results[0].cell(0).rain).toBe(2);
  const preset = definition.preset({ id: "wetter" }, { rain: 5 });
  const selected = definition.select(JSON.parse(JSON.stringify(preset)));
  selected.compile(setup).run(adapter, {
    applyEffect: (result) => {
      results.push(result);
    },
  });
  expect(results[1].cell(0)).toMatchObject({ elevation: 17, rain: 5 });
  expect(Object.isFrozen(selected.latitudeBounds)).toBe(true);
  expect(() => definition.select({ ...preset, recipe: "other" })).toThrow("Invalid map file");
  expect(() =>
    definition.select({ ...preset, latitudeBounds: { topLatitude: 0, bottomLatitude: 0 } })
  ).toThrow("Inverted");
  expect(() => definition.preset({}, { rain: -1 })).toThrow("Unsupported");
  expect(() =>
    selected.compile(
      admitMapSetup({ ...setup, latitudeBounds: { ...latitudeBounds, topLatitude: 80 } })
    )
  ).toThrow("latitude differ");
});

test("only authored edits may fill missing settings", () => {
  const defaults = definition.preset();
  expect(defaults.config).toEqual({ rain: 2, region: 1 });
  const edited = definition.preset({}, { rain: 0 });
  expect(edited.config).toEqual({ rain: 0, region: 1 });
  expect(() => definition.select(undefined)).toThrow("Invalid map file");
  for (const config of [
    {},
    { rain: 0 },
    { rain: "2", region: 1 },
    { rain: 2, region: 1, extra: 1 },
  ]) {
    expect(() => definition.select({ ...defaults, config })).toThrow();
  }
  expect(() => definition.select({ ...defaults, config: { rain: -1, region: 1 } })).toThrow(
    "Unsupported rain"
  );
});

test("portable definition bundles without game modules, product code or build tools", async () => {
  const result = await build({
    stdin: { contents: 'export {map} from "@civ7/mapgen-game"', resolveDir: process.cwd() },
    bundle: true,
    platform: "neutral",
    format: "esm",
    metafile: true,
    write: false,
  });
  expect(Object.keys(result.metafile.inputs).join("\n")).not.toMatch(
    /swooper|orison|esbuild|mapgen-game\/src\/(loader|adapter|compiler)|base-standard/i
  );
  expect(Object.values(result.metafile.outputs)[0].imports).toEqual([]);
});

function largeHost(ids = Array.from({ length: 10 }, (_, i) => i)): MapHostSetup {
  return {
    mapSizeId: "MAPSIZE_LARGE",
    dimensions: { width: 96, height: 60 },
    latitudeBounds,
    mapSeed: -1486618096,
    gameSeed: -1486618097,
    aliveMajorPlayerIds: ids,
    options: { game: {}, map: {}, player: ids.map((playerId) => ({ playerId, options: {} })) },
  };
}

test("the draft sizes match both base-standard/config/config.xml age domains", () => {
  const { sizes } = studioDraftSetup;
  expect(
    sizes.map(({ mapSizeId, dimensions, minPlayers, defaultPlayers, maxPlayers }) => [
      mapSizeId,
      dimensions.width,
      dimensions.height,
      minPlayers,
      defaultPlayers,
      maxPlayers,
    ])
  ).toEqual([
    ["MAPSIZE_TINY", 60, 38, 2, 4, 4],
    ["MAPSIZE_SMALL", 74, 46, 2, 6, 6],
    ["MAPSIZE_STANDARD", 84, 54, 2, 8, 8],
    ["MAPSIZE_LARGE", 96, 60, 2, 10, 10],
    ["MAPSIZE_HUGE", 106, 66, 2, 10, 12],
  ]);
  const draft = JSON.parse(JSON.stringify(studioDraftSetup));
  for (const { mapSizeId, minPlayers, maxPlayers } of sizes) {
    for (const count of [minPlayers, maxPlayers])
      expect(supportsStudioDraftSetup(draft, mapSizeId, count)).toBe(true);
    for (const count of [minPlayers - 1, 2.5, maxPlayers + 1, NaN])
      expect(supportsStudioDraftSetup(draft, mapSizeId, count)).toBe(false);
  }
  expect(supportsStudioDraftSetup(undefined, "MAPSIZE_LARGE", 10)).toBe(false);
  expect(supportsStudioDraftSetup(draft, "UNKNOWN", 2)).toBe(false);
  expect(supportsStudioDraftSetup(draft, "MAPSIZE_STANDARD", 6)).toBe(true);
});

test("one physical grid and two signed seeds reach the declared setup projection unchanged", () => {
  const facts = largeHost();
  let reads = 0;
  const projected = map({
    ...metadata,
    recipe: model,
    initialSetup: {
      requestedMapOptions: [],
      requestedGameOptions: [],
      requestedPlayerOptions: [],
      project(capture) {
        reads++;
        expect(capture).toMatchObject({
          mapSeed: facts.mapSeed,
          gameSeed: facts.gameSeed,
          dimensions: facts.dimensions,
          latitudeBounds,
          mapSizeId: facts.mapSizeId,
          aliveMajorPlayerIds: facts.aliveMajorPlayerIds,
          startSlotCapacity: { west: 6, east: 4, total: 10 },
        });
        return {
          mapSeed: capture.mapSeed,
          dimensions: capture.dimensions,
          latitudeBounds: capture.latitudeBounds,
        };
      },
    },
  }).select();
  const physical = definition.select().compile(facts);
  expect(projected.compile(facts).inspect()).toEqual(physical.inspect());
  expect(physical.plan.setup).toEqual(
    admitMapSetup({
      mapSeed: facts.mapSeed,
      dimensions: facts.dimensions,
      latitudeBounds,
    })
  );
  expect(createMapHeadlessAdapter(largeHost([7, 2, 11])).getAliveMajorIds()).toEqual([7, 2, 11]);
  expect(() => projected.compile({ ...facts, gameSeed: 2147483648 })).toThrow();
  expect(reads).toBe(1);
});

test("a size claim must agree with the grid, seeds, roster and ordered player evidence", () => {
  const facts = largeHost();
  const product = definition.select();
  for (const invalid of [
    { ...facts, mapSizeId: "UNKNOWN" },
    { ...facts, dimensions: { width: 84, height: 54 } },
    { ...facts, mapSeed: -2147483649 },
    { ...facts, gameSeed: 4294967295 },
    largeHost([0]),
    largeHost([1, 1]),
    largeHost([0, 64]),
    largeHost([1, 2.5]),
    largeHost([...facts.aliveMajorPlayerIds, 10]),
    { ...facts, options: { ...facts.options, player: [] } },
    { ...facts, options: { ...facts.options, player: [...facts.options.player].reverse() } },
  ]) {
    expect(() => product.compile(invalid)).toThrow();
    expect(() => createMapHeadlessAdapter(invalid)).toThrow();
  }
  const { options: _, ...partial } = facts;
  expect(() => product.compile(partial)).toThrow("complete host setup");
  expect(
    product.compile({ mapSeed: 7, latitudeBounds, dimensions: { width: 4, height: 6 } }).plan.setup
      .dimensions
  ).toEqual({ width: 4, height: 6 });
});
