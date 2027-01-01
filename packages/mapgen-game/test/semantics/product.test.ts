import { expect, test } from "bun:test";
import { MockAdapter } from "@civ7/adapter/testing";
import { admitMapSetup } from "@civ7/mapgen-core";
import { grids, recipe, step, Type } from "@civ7/mapgen-core/authoring";
import { map, mapEffect, type Proposal } from "@civ7/mapgen-game";
import { buildMapModFilePlan } from "@civ7/mapgen-game/registration";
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
