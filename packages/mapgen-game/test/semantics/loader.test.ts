import { expect, test } from "bun:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { mapProgramOptions } from "@civ7/mapgen-game/compiler";
import { build } from "esbuild";

// A second product takes only the required projection unless the test opts into wonders.
const program = await build({
  ...mapProgramOptions(process.cwd()),
  metafile: true,
  stdin: {
    resolveDir: process.cwd(),
    contents: `
 import {grids,recipe,step} from "@civ7/mapgen-core/authoring";
 import {map,mapEffect} from "@civ7/mapgen-game";
 import {register} from "@civ7/mapgen-game/loader";
 register(map({
   id:"example", name:"Example", authors:"Test", description:"Grid", sortIndex:2,
   latitudeBounds:{topLatitude:75,bottomLatitude:-70},
   recipe:recipe("grid",{terrain:[step("height",{
     controls:{},output:grids("example")("height",{data:"u8"}),run:()=>({data:new Uint8Array(24)})
   })]},{effect:mapEffect((world,{mapSeed:seed})=>({
     cell:i=>({terrain:i===23 ? scenario.terrain : "Flat", biome:"Plains", rain:2, region:1, elevation:seed}),
     wonders: scenario.wonders ? ({definitions,accept,stamp})=>{
       const point=scenario.anchor, d=definitions[0];
       if (accept(point,d)) stamp(point,d);
     } : undefined
   }))})
 }).select());
 `,
  },
});
const noop = () => {};
async function host() {
  const handlers: Record<string, (params?: object) => void> = {};
  const events: string[] = [];
  const reports: unknown[] = [];
  const scenario = {
    seed: 0xffffffff,
    failInit: false,
    wonders: false,
    terrain: "Flat",
    anchor: { x: 1, y: 2 },
    footprint: [9, 13, 10],
    observed: 630,
    wrongNameAt: -1,
    placementClass: undefined as string | undefined,
    noFeature: -1,
  };
  const wonder = { FeatureType: "FEATURE_REDWOOD_FOREST", Tiles: 3, Direction: -1, $hash: 10030 };
  const context = createContext({
    scenario,
    engine: {
      on(key: string, fn: () => void) {
        expect(handlers[key]).toBeUndefined();
        handlers[key] = fn;
      },
      call(method: string, params: object) {
        expect(method).toBe("SetMapInitData");
        expect(params).toMatchObject({
          wrapX: true,
          wrapY: false,
          topLatitude: 75,
          bottomLatitude: -70,
        });
        if (scenario.failInit) throw Error("Host declined");
      },
    },
    console: {
      log(line: string) {
        const prefix = "[MapGen] generation complete ";
        if (line.startsWith(prefix)) reports.push(JSON.parse(line.slice(prefix.length)));
      },
    },
    GameplayMap: {
      getGridWidth: () => 4,
      getGridHeight: () => 6,
      getMapSize: () => 1,
      getRandomSeed: () => scenario.seed,
      getResourceType: () => -1,
      getElevation: () => 10,
      isWater: (x: number, y: number) => x === 0 && y < 2,
      isNavigableRiver: (_x: number, y: number) => y === 1,
      getFeatureType: (x: number, y: number) =>
        scenario.wrongNameAt === x + y * 4
          ? 7
          : scenario.footprint.includes(x + y * 4)
            ? scenario.observed
            : -1,
    },
    FeatureTypes: {
      get NO_FEATURE() {
        return scenario.noFeature;
      },
    },
    GameInfo: {
      Maps: { lookup: () => ({ NumNaturalWonders: 1 }) },
      Terrains: [{ TerrainType: "TERRAIN_NAVIGABLE_RIVER", Index: 6 }],
      Feature_NaturalWonders: [wonder],
      Features: {
        lookup(id: number) {
          if (id === 7) return { FeatureType: "FEATURE_OTHER" };
          if (id === wonder.$hash || id === 630 || id === 0)
            return { FeatureType: wonder.FeatureType, PlacementClass: scenario.placementClass };
        },
      },
    },
    Configuration: { getMapValue: () => [] },
    TerrainBuilder: {
      validateAndFixTerrain: noop,
      stampContinents: noop,
      generateCliffsFromElevation: noop,
      storeWaterData: noop,
      setElevation: (data: number[]) => events.push("seed " + data[0]),
      setRainfall: noop,
      modelRivers: () => events.push("rivers"),
      getRandomNumber: () => 0,
      canHaveFeatureParam(...args: unknown[]) {
        expect(args).toEqual([
          scenario.anchor.x,
          scenario.anchor.y,
          { Feature: wonder.$hash, Direction: wonder.Direction, Elevation: 10 },
        ]);
        return true;
      },
      setFeatureType(_x: number, _y: number, data: object) {
        expect(data).toEqual({ Feature: wonder.$hash, Direction: wonder.Direction, Elevation: 10 });
        events.push("stamp");
        return true;
      },
    },
    AreaBuilder: { recalculateAreas: noop },
    ResourceBuilder: { setResourceType: noop },
    MapConstructibles: { addDiscovery: noop },
    Players: { getAliveMajorIds: () => [2] },
    StartPositioner: { setStartPosition: noop },
    FertilityBuilder: { recalculate: noop },
  });
  const modules: Record<string, Record<string, unknown>> = {
    "hex-map": {
      HexTileDesc: class {},
      HexMap: class {
        initFromTiles(w: number, h: number, read: (x: number, y: number) => object) {
          expect([w, h]).toEqual([4, 6]);
          expect(read(3, 5)).toMatchObject({
            terrainType: 3,
            biomeType: 4,
            featureType: 0,
            playerLandmassId: 1,
          });
        }
        writeToTerrainBuilder() {
          events.push("write");
        }
      },
    },
    "voronoi-types": {
      TerrainType: { Unknown: 0, Flat: 3, NavRiver: 6 },
      BiomeType: { Plains: 4 },
      FeatureType: { None: 0 },
      WrapType: { WrapX: 1 },
    },
    "map-globals": {
      g_PolarWaterRows: 2,
      g_RequiredBufferBetweenMajorStarts: 6,
      g_DesiredBufferBetweenMajorStarts: 12,
    },
    "assign-advanced-start-region": { assignAdvancedStartRegions: () => events.push("finish") },
    "assign-starting-plots": {
      assignStartPositions: noop,
      chooseStartSectors: noop,
      assignStartPositionsFromHexMap: () => [undefined, undefined, 8],
    },
    "player-areas": { CreatePlayerRegions: () => [], CreateMajorPlayerAreas: noop },
    "discovery-generator": {
      generateDiscoveries: (_w: number, _h: number, starts: number[]) =>
        events.push("starts " + starts.join()),
    },
    "elevation-terrain-generator": { expandCoasts: noop, generateLakes: noop },
    "feature-biome-generator": {
      addFeatures: () => events.push("features"),
      designateBiomes: noop,
    },
    "resource-generator": { generateResources: () => events.push("resources") },
    "resource-placement-common": {},
    "snow-generator": { generateSnow: noop },
    "map-utilities": { needHumanNearEquator: noop },
    "voronoi-utils": { VoronoiUtils: class {} },
  };
  const script = new SourceTextModule(program.outputFiles[0].text, { context });
  await script.link((spec) => {
    expect(spec).toStartWith("/base-standard/");
    const exports = modules[spec.slice(spec.lastIndexOf("/") + 1, -3)];
    return new SyntheticModule(
      Object.keys(exports),
      function () {
        for (const [k, v] of Object.entries(exports)) this.setExport(k, v);
      },
      { context }
    );
  });
  await script.evaluate();
  return {
    init: () => handlers.RequestMapInitData({}),
    generate: () => handlers.GenerateMap(),
    scenario,
    events,
    reports,
    wonder,
  };
}

test("one initialization permits rerolls and delegates omitted policies, failed reinit revokes it", async () => {
  expect(Object.keys(program.metafile.inputs).join("\n")).not.toMatch(/swooper|orison/i);
  expect(program.outputFiles[0].text).not.toMatch(
    /DEFAULT_PLOT_EFFECT_TYPES|createHeadlessAdapter/
  );
  const { generate, init, scenario, events, reports } = await host();
  expect(generate).toThrow("before RequestMapInitData");
  init();
  generate();
  expect(events).toEqual([
    "write",
    "seed -1",
    "rivers",
    "features",
    "resources",
    "starts 8",
    "finish",
  ]);
  expect(reports).toEqual([
    {
      id: "example",
      mapSeed: -1,
      width: 4,
      height: 6,
      starts: 1,
      landWaterDifferences: 1,
      coverReadbackMismatches: 0,
    },
  ]);
  scenario.seed = -1486618096 >>> 0;
  generate();
  expect(events).toContain("seed -1486618096");
  scenario.failInit = true;
  expect(init).toThrow("Host declined");
  expect(generate).toThrow("before RequestMapInitData");
  expect(reports.length).toBe(2);
});

test("invalid reroll or invalid final tile stops before terrain writes", async () => {
  const { generate, init, scenario, events, reports } = await host();
  init();
  for (const seed of [2 ** 32, -0x8000_0001, 1.5, Number.NaN]) {
    scenario.seed = seed;
    expect(generate).toThrow("Civ7 map seed");
  }
  scenario.seed = 0;
  for (const terrain of ["Unknown", "NavRiver"]) {
    scenario.terrain = terrain;
    expect(generate).toThrow("Invalid tile projection at 23");
  }
  expect(events).toEqual([]);
  expect(reports).toEqual([]);
});

test("native hash, catalog id and local feature index differ across a three-cell footprint", async () => {
  const { generate, init, scenario, events, reports, wonder } = await host();
  init();
  scenario.wonders = true;
  wonder.Tiles = 1;
  expect(generate).toThrow("inconsistent wonder footprint");
  expect(events).not.toContain("stamp");
  wonder.Tiles = 3;
  generate();
  scenario.footprint = [9, 13];
  expect(generate).toThrow("Wonder footprint differs");
  scenario.footprint = [9, 13, 10];
  scenario.observed = Number.NaN;
  expect(generate).toThrow("Wonder footprint differs");
  expect(events.filter((e) => e === "stamp")).toHaveLength(3);
  expect(reports).toHaveLength(1);
});

test("conflicting write identity or malformed native metadata stops before stamping", async () => {
  const { generate, init, scenario, events, reports, wonder } = await host();
  scenario.wonders = true;
  init();
  wonder.$hash = 7;
  expect(generate).toThrow("Inconsistent wonder identity");
  wonder.$hash = scenario.noFeature;
  expect(generate).toThrow("Invalid native wonder identity");
  wonder.$hash = -10030;
  for (const direction of [-2, 6, 1.5, NaN]) {
    wonder.Direction = direction;
    expect(generate).toThrow("wonder footprint");
  }
  expect(events).not.toContain("stamp");
  expect(reports).toHaveLength(0);
});

test("a native-only fixed class requires the exact connected name without guessing its orientation", async () => {
  const { generate, init, scenario, events, reports, wonder } = await host();
  scenario.wonders = true;
  scenario.placementClass = "FOURPARALLELAGRMWATERFALL";
  wonder.FeatureType = "FEATURE_NACHI_FALLS";
  wonder.Direction = 0;
  wonder.Tiles = 4;
  scenario.anchor = { x: 0, y: 2 };
  scenario.footprint = [8, 11, 15, 12];
  scenario.observed = 0;
  init();
  generate();
  for (const cells of [[8], [8, 11, 15, 2], [8, 11, 15, 12, 9]]) {
    scenario.footprint = cells;
    expect(generate).toThrow("Wonder footprint differs");
  }
  scenario.footprint = [8, 11, 15, 12];
  scenario.noFeature = 0;
  expect(generate).toThrow("Wonder footprint differs");
  expect(events.filter((event) => event === "stamp")).toHaveLength(5);
  expect(reports).toHaveLength(1);
});

test("live geometry can supersede a stale model, but invalid counts cannot authorize a write", async () => {
  const { generate, init, scenario, events, reports, wonder } = await host();
  scenario.wonders = true;
  scenario.placementClass = "TWO";
  scenario.footprint = [9, 10];
  wonder.Tiles = 2;
  init();
  generate();
  for (const count of [0, -1, 1, 2.5, NaN, 25]) {
    wonder.Tiles = count;
    expect(generate).toThrow("wonder footprint");
  }
  expect(events.filter((e) => e === "stamp")).toHaveLength(1);
  expect(reports).toHaveLength(1);
});

test("only a modeled class can predict that a fixed direction crosses the map edge", async () => {
  const { generate, init, scenario, events, reports, wonder } = await host();
  scenario.wonders = true;
  scenario.anchor = { x: 0, y: 0 };
  scenario.footprint = [0, 1, 2];
  wonder.FeatureType = "FEATURE_ACTIVE_ONLY";
  wonder.Direction = 2;
  init();
  // Both triangle neighbors would land on row -1. A native-only line need not use them.
  scenario.placementClass = "THREETRIANGLE";
  generate();
  expect(events).not.toContain("stamp");
  scenario.placementClass = "ACTIVE_LINE";
  generate();
  expect(events.filter((event) => event === "stamp")).toHaveLength(1);
  expect(reports).toHaveLength(2);
});

test("a native Bermuda triangle can rotate across the seam but cannot lose or gain cells", async () => {
  const { generate, init, scenario, events, reports, wonder } = await host();
  wonder.FeatureType = "FEATURE_BERMUDA_TRIANGLE";
  wonder.$hash = 12345;
  scenario.observed = 0;
  scenario.wonders = true;
  init();
  // The Large reference cluster translated onto a four-column grid. Any of
  // its three cells could have been the anchor.
  scenario.footprint = [9, 12, 13];
  for (const cell of scenario.footprint) {
    scenario.anchor = { x: cell % 4, y: Math.floor(cell / 4) };
    generate();
  }
  scenario.wrongNameAt = 12;
  expect(generate).toThrow("Wonder footprint differs");
  scenario.wrongNameAt = -1;
  scenario.anchor = { x: 0, y: 2 };
  scenario.footprint = [8, 15, 12];
  generate();
  // At the northern edge a forced direction zero would run off the map.
  scenario.anchor = { x: 1, y: 5 };
  scenario.footprint = [21, 17, 18];
  generate();
  for (const cells of [
    [21, 17],
    [21, 17, 22],
    [21, 17, 18, 22],
    [17, 18, 22],
    [21, 17, 1],
  ]) {
    scenario.footprint = cells;
    expect(generate).toThrow("Wonder footprint differs");
  }
  expect(events.filter((event) => event === "stamp")).toHaveLength(11);
  expect(reports).toHaveLength(5);
});

test("self-oriented four-tile stamps require the full connected name while fixed directions stay exact", async () => {
  const { generate, init, scenario, reports, wonder } = await host();
  scenario.wonders = true;
  init();
  wonder.FeatureType = "FEATURE_GRAND_CANYON";
  wonder.Tiles = 4;
  scenario.anchor = { x: 0, y: 2 };
  scenario.footprint = [8, 11, 15, 12];
  generate();
  scenario.footprint = [8, 11, 15, 2];
  expect(generate).toThrow("Wonder footprint differs");
  wonder.FeatureType = "FEATURE_MOUNT_FUJI";
  wonder.Tiles = 3;
  wonder.Direction = 2;
  scenario.footprint = [8, 15, 12];
  expect(generate).toThrow("Wonder footprint differs");
  scenario.footprint = [8, 4, 7];
  generate();
  expect(reports).toHaveLength(2);
});
