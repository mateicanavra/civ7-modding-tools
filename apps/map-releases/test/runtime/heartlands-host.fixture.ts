import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// A deliberately small host for the built ES module. Two regions, one
// eligible resource and one wonder slot. These writes are not native observations.
type Feature = { Feature: number; Direction: number; Elevation: number };
type Tile = {
  terrainType: number;
  biomeType: number;
  featureType: number;
  playerLandmassId: number;
};
type Cell = Tile & { coord: { x: number; y: number }; majorPlayerRegionId: number };
type Writes = {
  rain: number[][];
  deposits: number[][];
  seats: number[][];
  features: number[][];
  rivers: number[][];
  terrain?: number[][];
  elevation?: number[];
  fertility?: number[];
  discoveries?: number[];
  complete?: boolean;
};
// Policy ids are 32 (Gullfoss) and 0 (Bermuda). Write hashes and native
// feature indices deliberately differ from each other and from both ids.
const bermuda = process.argv[2] === "bermuda";
const nachi = process.argv[2] === "nachi";
const wonderHash = bermuda ? 10000 : 10032;
const wonderIndex = bermuda ? 600 : 632;
const goldHash = 901;

const width = 96,
  height = 60,
  n = width * height;
const i = (x: number, y: number) => x + width * y;
// The Large reference triangle, with (10,38) chosen as a synthetic anchor.
// Native direction -1 allows this rotation. Forcing 0 would include (11,38).
const triangle = [i(10, 38), i(9, 39), i(10, 39)];
// Only the active table knows Nachi. Its four connected cells here are synthetic.
// Keep Gullfoss eligible behind it so a skipped row could still finish the game.
const falls = [i(11, 14), i(12, 14), i(11, 15), i(12, 15)];
const nachiIndex = 699;
const nachiRow = {
  FeatureType: "FEATURE_NACHI_FALLS",
  Tiles: 4,
  Direction: 0,
  PlaceFirst: true,
  $hash: 10999,
};
const nop = () => undefined;
const table = <T>(rows: T[]) => Object.assign(rows, { lookup: (k: number) => rows[k] });
async function load(file: URL) {
  let seed: number,
    record: Writes,
    tiles: Cell[],
    water: Int32Array,
    elevation: number[],
    cover: Int32Array,
    resources: Int32Array;
  let weighted = false;
  let wonderChecks = 0;
  let nachiReadBack = false;
  let completionLogged = false;
  let accepted = -1;
  let reportWrongResource = false;
  let partialWonder = false;
  let initCalls = 0;
  let riverMatrix: number[] | undefined;
  const summaries: unknown[] = [];
  const marker = "[MapGen] generation complete ";
  const handlers: Record<string, (data?: { width: number; height: number }) => void> = {};
  const type = { Ocean: 1, Coast: 2, Flat: 3, Rough: 4, Mountainous: 5 };
  const terrains = table(
    ["", "OCEAN", "COAST", "FLAT", "HILL", "MOUNTAIN", "NAVIGABLE_RIVER"].map((k, Index) => ({
      TerrainType: "TERRAIN_" + k,
      Index,
    }))
  );
  const features = table(
    [
      "FOREST",
      "SAVANNA_WOODLAND",
      "RAINFOREST",
      "SAGEBRUSH_STEPPE",
      "TAIGA",
      "MARSH",
      "WATERING_HOLE",
      "MANGROVE",
      "OASIS",
      "TUNDRA_BOG",
      "REEF",
      "COLD_REEF",
      "ATOLL",
      "LOTUS",
    ].map((k, Index) => ({
      FeatureType: "FEATURE_" + k,
      Index,
      FeatureClassType: "FEATURE_CLASS_VEGETATED",
    }))
  );
  const wonder = {
    FeatureType: bermuda ? "FEATURE_BERMUDA_TRIANGLE" : "FEATURE_GULLFOSS",
    Index: wonderIndex,
    FeatureClassType: "FEATURE_CLASS_NATURAL_WONDER",
  };
  const gold = { ResourceType: "RESOURCE_GOLD" };
  const game = {
    getGridWidth: () => width,
    getGridHeight: () => height,
    getRandomSeed: () => seed,
    getMapSize: () => "MAPSIZE_LARGE",
    getElevation: (x: number, y: number) => elevation[i(x, y)],
    getTerrainType: (x: number, y: number) => tiles[i(x, y)].terrainType,
    getBiomeType: (x: number, y: number) => tiles[i(x, y)].biomeType,
    getFeatureType: (x: number, y: number) => cover[i(x, y)],
    getResourceType: (x: number, y: number) => resources[i(x, y)],
    getRiverType: (x: number, y: number) => water[i(x, y)],
    isWater: (x: number, y: number) => game.getTerrainType(x, y) <= 2,
    isLake: () => false,
    isFreshWater: (x: number, y: number) => water[i(x, y)] >= 0,
    isMountain: (x: number, y: number) => game.getTerrainType(x, y) === 5,
    isRiver: (x: number, y: number) => water[i(x, y)] >= 0,
    isNavigableRiver: (x: number, y: number) => water[i(x, y)] === 1,
    isNaturalWonder: (x: number, y: number) => [wonderIndex, nachiIndex].includes(cover[i(x, y)]),
    isAdjacentToRivers: () => true,
    hasPlotTag: () => false,
    getAreaId: () => 0,
    getPlotDistance: (x: number, y: number, a: number, b: number) =>
      Math.abs(x - a) + Math.abs(y - b),
  };
  const majors = [0, 1];
  const mapdata = {
    engine: {
      on: (key: string, fn: (typeof handlers)[string]) => {
        assert.ok(!handlers[key]);
        handlers[key] = fn;
      },
      call: (key: string, params: Record<string, unknown>) => {
        initCalls++;
        assert.equal(key, "SetMapInitData");
        assert.equal(params.wrapX, true);
        assert.equal(params.wrapY, false);
        assert.equal(params.topLatitude, 74);
        assert.equal(params.bottomLatitude, -74);
      },
    },
    GameplayMap: game,
    GameInfo: {
      Terrains: terrains,
      Features: Object.assign(features, {
        lookup: (k: number) => {
          if (nachi && (k === nachiIndex || k === nachiRow.$hash)) {
            if (k === nachiIndex && cover[falls[0]] === k) nachiReadBack = true;
            return {
              ...wonder,
              FeatureType: nachiRow.FeatureType,
              PlacementClass: "FOURPARALLELAGRMWATERFALL",
              Index: nachiIndex,
            };
          }
          return k === wonderIndex || k === wonderHash ? wonder : features[k];
        },
      }),
      Resources: Object.assign([gold], {
        lookup: (k: number) => {
          if (k === goldHash && reportWrongResource) return { ResourceType: "RESOURCE_SILVER" };
          return k === goldHash || k === 0 ? gold : undefined;
        },
      }),
      Feature_NaturalWonders: [
        ...(nachi ? [nachiRow] : []),
        {
          FeatureType: wonder.FeatureType,
          Tiles: bermuda ? triangle.length : 1,
          Direction: -1,
          PlaceFirst: !nachi,
          $hash: wonderHash,
        },
      ],
      Biomes: table([]),
      Civilizations: table([]),
      Leaders: table([]),
      Maps: { lookup: () => ({ NumNaturalWonders: 1 }) },
    },
    TerrainBuilder: {
      stampContinents: nop,
      validateAndFixTerrain: nop,
      generateCliffsFromElevation: nop,
      storeWaterData: nop,
      setElevation: (data: ArrayLike<number>) => {
        elevation = Array.from(data);
      },
      setRainfall: (x: number, y: number, v: number) => record.rain.push([i(x, y), v]),
      getRandomNumber: () => 0,
      canHaveFeature: () => true,
      canHaveFeatureParam(...args: [number, number, Feature]) {
        assert.equal(args.length, 3);
        const [x, y, f] = args;
        assert.equal(f.Elevation, game.getElevation(x, y));
        wonderChecks++;
        if (nachi && f.Feature === nachiRow.$hash) {
          assert.equal(f.Direction, 0);
          return i(x, y) === falls[0];
        }
        assert.equal(f.Feature, wonderHash);
        assert.equal(f.Direction, -1);
        return bermuda ? i(x, y) === triangle[0] : !game.isWater(x, y);
      },
      setFeatureType: (x: number, y: number, f: Feature) => {
        if (nachi && f.Feature === nachiRow.$hash) {
          assert.equal(i(x, y), falls[0]);
          assert.equal(f.Direction, 0);
          assert.equal(f.Elevation, game.getElevation(x, y));
          for (const plot of falls) cover[plot] = nachiIndex;
          if (partialWonder) cover[falls[3]] = wonderIndex;
        } else if (f.Feature === wonderHash) {
          assert.equal(f.Direction, -1);
          const plots = bermuda ? triangle : [i(x, y)];
          assert.equal(i(x, y), plots[0]);
          for (const plot of partialWonder ? plots.slice(0, 2) : plots) {
            cover[plot] = wonderIndex;
          }
        } else cover[i(x, y)] = f.Feature;
        record.features.push([i(x, y), f.Feature]);
        return true;
      },
      setRiverInfo: (x: number, y: number, d: number, r: number) => {
        water[i(x, y)] = r;
        record.rivers.push([i(x, y), d, r]);
      },
      finalizeRivers: nop,
      addFloodplains: nop,
      modelRivers: nop,
    },
    AreaBuilder: { recalculateAreas: nop, isAreaConnectedToOcean: () => true },
    MapRivers: { isRiverConnectedToOcean: () => true },
    ResourceBuilder: {
      getGeneratedMapResources: () => [0],
      canHaveResource(...args: [number, number, number, boolean]) {
        const [x, y, id, afterWeighting] = args;
        assert.equal(args.length, 4);
        assert.equal(weighted, true);
        assert.equal(id, 0);
        assert.equal(afterWeighting, true);
        accepted = i(x, y);
        return !game.isWater(x, y);
      },
      setResourceType: (x: number, y: number, r: number) => {
        assert.equal(r, 0);
        assert.equal(accepted, i(x, y));
        accepted = -1;
        resources[i(x, y)] = goldHash;
        record.deposits.push([i(x, y), r]);
      },
    },
    StartPositioner: {
      getPlotFertilityForCoord: () => 10,
      getStartPositionScore: () => 10,
      setStartPosition: (pos: number, id: number) => {
        record.seats.push([id, pos]);
      },
    },
    Players: { getAliveMajorIds: () => majors, get: () => ({}), isHuman: () => false },
    Configuration: { getMapValue: () => [] },
    MapConstructibles: { addDiscovery: nop },
    FertilityBuilder: { recalculate: nop },
    PlotTags: { PLOT_TAG_ISLAND: 1 },
    RiverTypes: { RIVER_MINOR: 0, RIVER_NAVIGABLE: 1, NO_RIVER: -1 },
    ResourceTypes: { NO_RESOURCE: -1 },
    FeatureTypes: { NO_FEATURE: -1 },
    DirectionTypes: Object.fromEntries(
      ["WEST", "EAST", "NORTHWEST", "NORTHEAST", "SOUTHWEST", "SOUTHEAST"].map((s, k) => [
        "DIRECTION_" + s,
        k,
      ])
    ),
    console: {
      log(message: string, data: string) {
        if (message.includes("[mapgen-complete]")) completionLogged = true;
        if (message === "River intent/readback") {
          assert.equal(riverMatrix, undefined);
          riverMatrix = JSON.parse(data);
        }
        if (message.startsWith(marker)) {
          assert.equal(record.complete, true);
          summaries.push(JSON.parse(message.slice(marker.length)));
        }
      },
      error: console.error,
    },
  };
  class HexMap {
    initFromTiles(w: number, h: number, read: (x: number, y: number) => Tile) {
      assert.equal(w, width);
      assert.equal(h, height);
      tiles = Array.from({ length: n }, (_, p) => {
        const x = p % w,
          y = Math.floor(p / w);
        return { ...read(x, y), coord: { x, y }, majorPlayerRegionId: Number(x >= w / 2) };
      });
    }
    writeToTerrainBuilder() {
      record.terrain = tiles.map((t) => [
        t.terrainType,
        t.biomeType,
        t.featureType,
        t.playerLandmassId,
      ]);
    }
    getTiles() {
      return [tiles];
    }
  }
  const mods: Record<string, Record<string, unknown>> = {
    "hex-map": { HexMap, HexTileDesc: class {} },
    "voronoi-types": {
      TerrainType: type,
      BiomeType: { Ocean: 1, Desert: 2, Grassland: 3, Plains: 4, Tropical: 5, Tundra: 6 },
      FeatureType: { None: 0, Volcano: 1 },
      WrapType: { WrapX: 1 },
    },
    "map-globals": {
      g_RequiredBufferBetweenMajorStarts: 6,
      g_DesiredBufferBetweenMajorStarts: 12,
      g_PolarWaterRows: 2,
    },
    "player-areas": {
      CreatePlayerRegions: () => [],
      CreateMajorPlayerAreas: (
        _world: unknown,
        _regions: unknown,
        score: (cell: Cell) => number
      ) => {
        record.fertility = tiles.map(score);
      },
    },
    "assign-starting-plots": {
      assignStartPositionsFromHexMap: () => {
        throw Error("Unexpected fallback to official start placement");
      },
      assignStartPositions: nop,
      chooseStartSectors: nop,
    },
    "assign-advanced-start-region": {
      assignAdvancedStartRegions: () => {
        assert.equal(record.complete, undefined);
        record.complete = true;
      },
    },
    "discovery-generator": {
      generateDiscoveries: (w: number, h: number, starts: number[], margin: number) => {
        assert.deepEqual([w, h, margin], [width, height, 2]);
        record.discoveries = Array.from(starts);
      },
    },
    "snow-generator": { generateSnow: nop },
    "voronoi-utils": { VoronoiUtils: {} },
    "feature-biome-generator": { addFeatures: nop, designateBiomes: nop },
    "elevation-terrain-generator": { expandCoasts: nop, generateLakes: nop },
    "map-utilities": { needHumanNearEquator: nop },
    "resource-generator": { generateResources: nop },
    "resource-placement-common": {
      prepareResourceSet: () => ({
        activeResourceIndices: [0],
        resourceAssignedLandmass: [0],
        resolvedValidBiomes: [{ tileGroupId: 1, resourceIdx: 0, weight: 1 }],
      }),
      buildPlacementContext: () => ({
        tileIdCache: tiles.map((t) => Number(t.terrainType === 3)),
        adjToLandCache: [],
        regionIdCache: tiles.map((t) => t.majorPlayerRegionId + 1),
      }),
      buildBlueNoiseWindows: () => {
        weighted = true;
        return {
          metrics: { resourceDesiredCount: [9], resourceMinimumPerLandmass: [1] },
        };
      },
      DENSITY_TARGET: 0.15,
      MAX_DENSITY: 0.5,
      NUM_LANDMASS_GROUPS: 2,
      isResourceAllowedOnLandmass: () => true,
    },
  };
  const context = vm.createContext(mapdata);
  const main = new vm.SourceTextModule(readFileSync(file, "utf8"), { context });
  await main.link((spec) => {
    const mod = mods[spec.slice(spec.lastIndexOf("/") + 1, -3)];
    assert.ok(mod, "Unexpected external: " + spec);
    return new vm.SyntheticModule(
      Object.keys(mod),
      function () {
        for (const [key, value] of Object.entries(mod)) this.setExport(key, value);
      },
      { context }
    );
  });
  await main.evaluate();
  assert.deepEqual(Object.keys(handlers).sort(), ["GenerateMap", "RequestMapInitData"]);
  return (s: number, mode: "init" | "reuse" | "wrong-resource" | "partial-wonder") => {
    summaries.length = 0;
    riverMatrix = undefined;
    reportWrongResource = mode === "wrong-resource";
    partialWonder = mode === "partial-wonder";
    weighted = false;
    wonderChecks = 0;
    nachiReadBack = false;
    completionLogged = false;
    seed = s;
    cover = new Int32Array(n).fill(-1);
    resources = new Int32Array(n).fill(-1);
    water = new Int32Array(n).fill(-1);
    record = { rain: [], deposits: [], seats: [], features: [], rivers: [] };
    if (mode === "init") handlers.RequestMapInitData({ width, height });
    assert.equal(initCalls, 1);
    function checkStamp() {
      const known = record.features.filter(([, id]) => id === wonderHash);
      if (!nachi) return assert.equal(known.length, 1);
      assert.equal(known.length, 0, "Gullfoss filled the slot reserved for Nachi");
      const stamps = record.features.filter(([, id]) => id === nachiRow.$hash);
      assert.deepEqual(stamps, [[falls[0], nachiRow.$hash]]);
      assert.equal(nachiReadBack, true);
      assert.deepEqual(
        falls.map((plot) => cover[plot]),
        [nachiIndex, nachiIndex, nachiIndex, partialWonder ? wonderIndex : nachiIndex]
      );
    }
    if (reportWrongResource || partialWonder) {
      assert.throws(
        () => handlers.GenerateMap(),
        reportWrongResource
          ? /Mismatched resource/
          : nachi
            ? /Wonder footprint differs: FEATURE_NACHI_FALLS/
            : /Wonder footprint differs: FEATURE_BERMUDA_TRIANGLE/
      );
      checkStamp();
      if (partialWonder && bermuda) {
        assert.deepEqual(
          triangle.map((plot) => cover[plot]),
          [wonderIndex, wonderIndex, -1]
        );
      }
      assert.equal(record.deposits.length, partialWonder ? 0 : 1);
      assert.deepEqual(record.seats, []);
      assert.equal(record.discoveries, undefined);
      assert.equal(record.complete, undefined);
      assert.equal(completionLogged, false);
      assert.equal(summaries.length, 0);
      return;
    }
    handlers.GenerateMap();
    assert.equal(record.complete, true);
    assert.equal(completionLogged, true);
    assert.equal(record.terrain?.length, n);
    assert.ok(wonderChecks > 0);
    checkStamp();
    if (bermuda) {
      for (const plot of triangle) assert.equal(cover[plot], wonderIndex);
    }
    assert.equal(record.deposits.length, 9);
    assert.deepEqual(record.seats.map(([id]) => id).sort(), majors);
    assert.equal(new Set(record.discoveries).size, 2);
    assert.deepEqual(
      record.discoveries,
      record.seats.map(([, position]) => position)
    );
    record.elevation = elevation;
    assert.equal(summaries.length, 1);
    const digest = createHash("sha256")
      .update(JSON.stringify(record, Object.keys(record).sort()))
      .digest("hex");
    return {
      digest,
      summary: summaries[0],
      riverMatrix,
      seats: record.seats,
      seam: record.rivers.find(([plot]) => plot === 2400),
    };
  };
}
// Generate twice in the same module to catch a stale seed or cached proposal.
const generate = await load(
  new URL("../../dist/heartlands/maps/orison-heartlands.js", import.meta.url)
);
if (bermuda || nachi) {
  const complete = generate(-1486618096, "init");
  generate(-1486618096, "partial-wonder");
  process.stdout.write(JSON.stringify(complete));
} else {
  const first = generate(-315697329, "init");
  const second = generate(-1486618096, "reuse");
  generate(-1486618096, "wrong-resource");
  process.stdout.write(JSON.stringify([first, second]));
}
