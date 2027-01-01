import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { MockAdapter } from "@civ7/adapter/testing";
import {
  civ7MapScriptTextEncoderBanner,
  civ7TypeBoxCompatibilityPlugin,
} from "@civ7/mapgen-game/compiler";
import { build } from "esbuild";

const mapContextProbe = {
  adapterCreationCount: 0,
  onCreate: null as (() => void) | null,
};

mock.module("@civ7/mapgen-game/adapter", () => {
  return {
    Civ7Adapter: MockAdapter,
    createCiv7Adapter: () => {
      mapContextProbe.adapterCreationCount += 1;
      if (mapContextProbe.adapterCreationCount > 1) mapContextProbe.onCreate?.();
      return new MockAdapter({
        width: 2,
        height: 2,
        mapSizeId: 4,
        mapInfo: {
          MapSizeType: "MAPSIZE_TINY",
          GridWidth: 2,
          GridHeight: 2,
          PlayersLandmass1: 1,
          PlayersLandmass2: 1,
        },
      });
    },
  };
});

import {
  CIV7_GAME_OPTION_DESCRIPTORS,
  CIV7_MAP_OPTION_DESCRIPTORS,
  CIV7_PLAYER_OPTION_DESCRIPTORS,
} from "@civ7/map-policy/setup";
import {
  bindRecipe,
  createRecipe,
  createStage,
  defineInitialSetup,
  grids,
  type RecipeModule,
  step,
  Type,
} from "@civ7/mapgen-core/authoring";
import {
  BOUNDED_JSON_LOG_MAX_LINE_LENGTH,
  decodeBoundedJsonLogSeries,
} from "@civ7/mapgen-core/lib/log";

for (const specifier of [
  "/base-standard/maps/map-globals.js",
  "/base-standard/scripts/hex-map.js",
  "/base-standard/scripts/voronoi-types.js",
  "/base-standard/maps/assign-starting-plots.js",
  "/base-standard/maps/resource-placement-common.js",
  "/base-standard/scripts/player-areas.js",
])
  mock.module(specifier, () => ({}));
const { map } = await import("@civ7/mapgen-game");
const { register } = await import("@civ7/mapgen-game/loader");
const metadata = {
  authors: "Test",
  sortIndex: 1,
  description: "Sample",
  latitudeBounds: { topLatitude: 60, bottomLatitude: -60 },
};
const MAP_SEA_LEVEL_OPTION = descriptorById(CIV7_MAP_OPTION_DESCRIPTORS, "MapSeaLevel");
const RULESET_OPTION = descriptorById(CIV7_GAME_OPTION_DESCRIPTORS, "Ruleset");
const PLAYER_TEAM_OPTION = descriptorById(CIV7_PLAYER_OPTION_DESCRIPTORS, "PlayerTeam");

describe("selected native product", () => {
  afterEach(() => {
    mock.restore();
    mapContextProbe.adapterCreationCount = 0;
    mapContextProbe.onCreate = null;
    delete (globalThis as any).engine;
    delete (globalThis as any).GameplayMap;
    delete (globalThis as any).Configuration;
    delete (globalThis as any).Players;
  });

  test("executes one genuine plan and correlates evidence only after successful compilation", () => {
    const handlers = new Map<string, (value?: unknown) => void>();
    const logs: string[] = [];
    spyOn(console, "log").mockImplementation((...args) => {
      logs.push(args.join(" "));
    });
    (globalThis as any).engine = {
      on: (name: string, fn: () => void) => handlers.set(name, fn),
      call: mock(),
    };
    const getRandomSeed = mock(() => 999);
    (globalThis as any).GameplayMap = { getRandomSeed };
    const order: string[] = [];
    mapContextProbe.onCreate = () => {
      expect(payloadAfter(logs, "[mapgen-evidence]")).toMatchObject({ mapId: "test-map" });
      order.push("adapter");
    };
    const ran = mock(() => {
      order.push("execute");
      return { value: new Uint8Array(4) };
    });
    const stage = createStage({
      id: "terrain",
      steps: [
        step("field", { controls: {}, output: grids("test")("field", { value: "u8" }), run: ran }),
      ],
    });
    const recipe = bindRecipe(createRecipe({ id: "test.base", stages: [stage], operations: {} }));
    const product = map({ ...metadata, id: "test-map", name: "Test Map", recipe }).select();
    const runCorrelation = {
      requestId: "studio-run-in-game-test",
      runArtifactId: "run-0123456789abcdef0123",
      canonicalConfigDigest: "canonical-config-digest",
      launchEnvelopeDigest: "envelope-hash",
      generationManifestDigest: "manifest-digest",
    };
    expect(() => register(product, { seed: 123, runCorrelation: {} as any })).toThrow(
      "complete runCorrelation"
    );
    expect(() => register(product, { ...runCorrelation } as any)).toThrow(
      "complete runCorrelation"
    );
    // Unsigned values belong to the native bridge only, never to a submitted Run.
    expect(() => register(product, { runCorrelation, seed: -1486618096 >>> 0 })).toThrow(
      "complete runCorrelation"
    );
    expect(handlers.size).toBe(0);
    register(product, { sourceConfigId: "studio-current", runCorrelation, seed: 123 });
    handlers.get("RequestMapInitData")!({ mapSize: 4, width: 2, height: 2 });
    handlers.get("GenerateMap")!();
    expect(getRandomSeed).not.toHaveBeenCalled();
    expect(ran).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["adapter", "execute"]);
    mapContextProbe.onCreate = null;
    const payload = payloadAfter(logs, "[mapgen-evidence]");
    expect(payload).toMatchObject({
      ...runCorrelation,
      seed: 123,
      mapId: product.id,
      sourceConfigId: "studio-current",
      recipePlan: product
        .compile({
          mapSeed: 123,
          dimensions: { width: 2, height: 2 },
          latitudeBounds: metadata.latitudeBounds,
        })
        .inspect(),
    });
    expect(payloadAfter(logs, "[mapgen-complete]")).toEqual(payload);
    logs.length = 0;
    handlers.get("RequestMapInitData")!({ mapSize: 4, width: 3, height: 2 });
    expect(() => handlers.get("GenerateMap")!()).toThrow();
    expect(ran).toHaveBeenCalledTimes(1);
    expect(logs.some((line) => line.includes("[mapgen-complete]"))).toBe(false);
  });
  test("captures requested Civ7 setup evidence once and projects it for a product recipe", () => {
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const logs: string[] = [];
    spyOn(console, "log").mockImplementation((...args: unknown[]) => logs.push(args.join(" ")));
    (globalThis as any).engine = {
      on: mock((event: string, handler: (...args: unknown[]) => void) => {
        handlers.set(event, handler);
      }),
      call: mock(),
    };
    (globalThis as any).GameplayMap = {
      getMapSize: mock(() => 4),
      getRandomSeed: mock(() => 321),
    };
    const getGameValue = mock((key: string) => {
      if (key === "RandomSeed") return 654;
      if (key === "RuleSet") return "RULESET_STANDARD";
      return undefined;
    });
    const getMapValue = mock((key: string) => {
      if (key === "SeaLevel") return "SEA_LEVEL_NORMAL";
      return undefined;
    });
    const getAliveMajorIds = mock(() => [7, 3]);
    (globalThis as any).Configuration = {
      getGameValue,
      getMapValue,
      getPlayer: mock((playerId: number) => ({
        getValue: mock((key: string) => (playerId === 7 && key === "Team" ? 3 : undefined)),
      })),
    };
    (globalThis as any).Players = { getAliveMajorIds };

    const project = mock((capture: any) => ({
      physical: {
        mapSeed: capture.mapSeed,
        dimensions: capture.dimensions,
        latitudeBounds: capture.latitudeBounds,
      },
      gameSeed: capture.gameSeed,
      seaLevel: "normal".repeat(250),
    }));
    const recipe = bindRecipe(concreteProductRecipe);
    expect(() => map({ ...metadata, id: "missing", name: "Missing", recipe } as any)).toThrow(
      "initialSetup projector"
    );
    const product = map({
      ...metadata,
      id: "product-map",
      name: "Product Map",
      recipe,
      initialSetup: {
        requestedMapOptions: [MAP_SEA_LEVEL_OPTION],
        requestedGameOptions: [RULESET_OPTION],
        requestedPlayerOptions: [PLAYER_TEAM_OPTION],
        project,
      },
    }).select();
    register(product);
    handlers.get("RequestMapInitData")?.({
      mapSize: 4,
      width: 2,
      height: 2,
      topLatitude: 60,
      bottomLatitude: -60,
    });
    handlers.get("GenerateMap")?.();

    expect(project).toHaveBeenCalledTimes(1);
    expect(getAliveMajorIds).toHaveBeenCalledTimes(1);
    expect(getMapValue.mock.calls).toEqual([["SeaLevel"]]);
    expect(getGameValue.mock.calls).toEqual([["RandomSeed"], ["RuleSet"]]);

    const capture = project.mock.calls[0]?.[0];
    expect(capture).toMatchObject({
      mapSeed: 321,
      gameSeed: 654,
      dimensions: { width: 2, height: 2 },
      latitudeBounds: { topLatitude: 60, bottomLatitude: -60 },
      mapSizeId: 4,
      aliveMajorPlayerIds: [7, 3],
      startSlotCapacity: { west: 1, east: 1, total: 2 },
      options: {
        map: [{ status: "available", key: "MapSeaLevel", value: "SEA_LEVEL_NORMAL" }],
        game: [{ status: "available", key: "Ruleset", value: "RULESET_STANDARD" }],
        player: [
          {
            playerId: 7,
            options: [{ status: "available", key: "PlayerTeam", value: 3 }],
          },
          {
            playerId: 3,
            options: [{ status: "unavailable", key: "PlayerTeam", reason: "value-unavailable" }],
          },
        ],
      },
    });
    const evidenceLines = logs.filter((line) => line.includes("[mapgen-evidence]"));
    const engineObservedLogs = logs.map((line) => line.slice(0, 1_022));
    expect(evidenceLines.length).toBeGreaterThan(1);
    expect(evidenceLines.every((line) => line.length <= BOUNDED_JSON_LOG_MAX_LINE_LENGTH)).toBe(
      true
    );
    expect(engineObservedLogs).toEqual(logs);
    expect(payloadAfter(engineObservedLogs, "[mapgen-evidence]")).toMatchObject({
      recipePlan: {
        recipeId: recipe.id,
        initialSetup: { definitionId: "test/product", value: project.mock.results[0]?.value },
      },
    });
    expect(payloadAfter(engineObservedLogs, "[mapgen-complete]")).toEqual(
      payloadAfter(engineObservedLogs, "[mapgen-evidence]")
    );
    logs.length = 0;
    project.mockImplementationOnce(() => ({
      physical: {
        mapSeed: 321,
        dimensions: { width: 2, height: 2 },
        latitudeBounds: metadata.latitudeBounds,
      },
      gameSeed: 1.5,
      seaLevel: "normal",
    }));
    expect(() => handlers.get("GenerateMap")!()).toThrow();
    expect(logs.some((line) => line.includes("[mapgen-"))).toBe(false);
  });
});
function descriptorById<
  Descriptor extends Readonly<{ parameterId: string }>,
  const ParameterId extends Descriptor["parameterId"],
>(
  descriptors: readonly Descriptor[],
  parameterId: ParameterId
): Extract<Descriptor, { parameterId: ParameterId }> {
  const descriptor = descriptors.find(
    (candidate): candidate is Extract<Descriptor, { parameterId: ParameterId }> =>
      candidate.parameterId === parameterId
  );
  if (!descriptor) throw new Error(`Missing generated Civ7 setup descriptor: ${parameterId}`);
  return descriptor;
}

function payloadAfter(lines: readonly string[], marker: string): unknown {
  const decoded = decodeBoundedJsonLogSeries(lines, marker);
  const payload = decoded.at(-1)?.payload;
  if (payload === undefined) throw new Error(`Missing complete bounded JSON log series: ${marker}`);
  return payload;
}
type CompatibleTextEncoder = Readonly<{
  encoding: string;
  encode: (input?: string) => Uint8Array;
  encodeInto: (
    source: string,
    destination: Uint8Array
  ) => Readonly<{ read: number; written: number }>;
}>;
type CompatibleTextEncoderConstructor = new () => CompatibleTextEncoder;

function evaluateBanner(
  existing?: CompatibleTextEncoderConstructor
): CompatibleTextEncoderConstructor {
  const sandbox: {
    TextEncoder?: CompatibleTextEncoderConstructor;
    Uint8Array: Uint8ArrayConstructor;
  } = { TextEncoder: existing, Uint8Array };
  runInNewContext(civ7MapScriptTextEncoderBanner, sandbox);
  if (!sandbox.TextEncoder) throw new Error("Civ7 TextEncoder banner installed no constructor");
  return sandbox.TextEncoder;
}

type TypeBoxCompatibilityProof = Readonly<{
  urls: readonly Readonly<{ href: string; pathname: string; hash: string }>[];
  canParse: readonly boolean[];
  plain: boolean;
  recursive: boolean;
  recursiveRefusal: boolean;
  fragment: boolean;
  fragmentRefusal: boolean;
  anchor: boolean;
  anchorRefusal: boolean;
}>;

async function evaluateTypeBoxCompatibility(): Promise<TypeBoxCompatibilityProof> {
  const result = await build({
    stdin: {
      contents: `
        import { Type } from "typebox";
        import { Compile } from "typebox/compile";
        import { TypeBoxURL } from "civ7:typebox-url";

        const recursiveSchema = Type.Cyclic(
          {
            JsonValue: Type.Union([
              Type.Null(),
              Type.Array(Type.Ref("JsonValue")),
            ]),
          },
          "JsonValue"
        );
        const fragmentSchema = {
          $id: "Root",
          $defs: { Leaf: Type.Object({ value: Type.Number() }) },
          $ref: "#/$defs/Leaf",
        };
        const anchorSchema = {
          $id: "https://example.test/root",
          $defs: { Leaf: { $anchor: "leaf", type: "number" } },
          $ref: "#leaf",
        };
        const urls = [
          new TypeBoxURL("http://unknown"),
          new TypeBoxURL("JsonValue", "http://unknown/"),
          new TypeBoxURL("#/$defs/Leaf", "http://unknown/Root"),
          new TypeBoxURL("#/$defs/Leaf", "urn:typebox:root:Root"),
          new TypeBoxURL("../Leaf", "https://example.test/group/Root"),
        ];
        globalThis.__typeBoxCompatibilityProof = {
          urls: urls.map(({ href, pathname, hash }) => ({ href, pathname, hash })),
          canParse: [
            TypeBoxURL.canParse("Leaf", "urn:typebox:root"),
            TypeBoxURL.canParse("#/$defs/Leaf", "urn:typebox:root:Root"),
            TypeBoxURL.canParse("../Leaf", "https://example.test/group/Root"),
            TypeBoxURL.canParse("https://example.test/Leaf", "urn:typebox:root"),
          ],
          anchor: Compile(anchorSchema).Check(1),
          anchorRefusal: Compile(anchorSchema).Check("one"),
          plain: Compile(Type.Object({ value: Type.Number() })).Check({ value: 1 }),
          recursive: Compile(recursiveSchema).Check([null, [null]]),
          recursiveRefusal: Compile(recursiveSchema).Check([1]),
          fragment: Compile(fragmentSchema).Check({ value: 1 }),
          fragmentRefusal: Compile(fragmentSchema).Check({ value: "one" }),
        };
      `,
      loader: "js",
      resolveDir: join(import.meta.dir, "..", ".."),
      sourcefile: "civ7-typebox-url-compatibility.js",
    },
    banner: { js: civ7MapScriptTextEncoderBanner },
    bundle: true,
    format: "iife",
    logLevel: "silent",
    platform: "neutral",
    plugins: [civ7TypeBoxCompatibilityPlugin],
    write: false,
  });
  const sandbox: { URL: undefined; __typeBoxCompatibilityProof?: TypeBoxCompatibilityProof } = {
    URL: undefined,
  };
  runInNewContext(result.outputFiles[0]!.text, sandbox);
  expect(sandbox.URL).toBeUndefined();
  if (!sandbox.__typeBoxCompatibilityProof) {
    throw new Error("Civ7 TypeBox compatibility bundle emitted no proof.");
  }
  return JSON.parse(JSON.stringify(sandbox.__typeBoxCompatibilityProof));
}

describe("Civ7 map-script build support", () => {
  test("preserves an existing TextEncoder implementation", () => {
    class ExistingTextEncoder implements CompatibleTextEncoder {
      readonly encoding = "utf-8";

      encode(): Uint8Array {
        return new Uint8Array();
      }

      encodeInto(): Readonly<{ read: number; written: number }> {
        return { read: 0, written: 0 };
      }
    }

    expect(evaluateBanner(ExistingTextEncoder)).toBe(ExistingTextEncoder);
  });

  test("installs deterministic UTF-8 encoding when the host omits TextEncoder", () => {
    const Encoder = evaluateBanner();
    const encoder = new Encoder();

    expect(encoder.encoding).toBe("utf-8");
    expect(Array.from(encoder.encode("map"))).toEqual([0x6d, 0x61, 0x70]);
    expect(Array.from(encoder.encode("é"))).toEqual([0xc3, 0xa9]);
    expect(Array.from(encoder.encode("🗺"))).toEqual([0xf0, 0x9f, 0x97, 0xba]);
    expect(Array.from(encoder.encode("\ud800"))).toEqual([0xef, 0xbf, 0xbd]);
  });

  test("encodes only complete code points into bounded destinations", () => {
    const encoder = new (evaluateBanner())();

    const oneByte = new Uint8Array(1);
    expect(encoder.encodeInto("é", oneByte)).toEqual({ read: 0, written: 0 });
    expect(Array.from(oneByte)).toEqual([0]);

    const threeBytes = new Uint8Array(3);
    expect(encoder.encodeInto("🗺", threeBytes)).toEqual({ read: 0, written: 0 });
    expect(Array.from(threeBytes)).toEqual([0, 0, 0]);

    const fourBytes = new Uint8Array(4);
    expect(encoder.encodeInto("🗺", fourBytes)).toEqual({ read: 2, written: 4 });
    expect(Array.from(fourBytes)).toEqual([0xf0, 0x9f, 0x97, 0xba]);

    const twoBytes = new Uint8Array(2);
    expect(encoder.encodeInto("aé", twoBytes)).toEqual({ read: 1, written: 1 });
    expect(Array.from(twoBytes)).toEqual([0x61, 0]);
  });

  test("keeps TypeBox compilation and reference resolution host-independent", async () => {
    const proof = await evaluateTypeBoxCompatibility();
    const oracle = [
      new URL("http://unknown"),
      new URL("JsonValue", "http://unknown/"),
      new URL("#/$defs/Leaf", "http://unknown/Root"),
      new URL("#/$defs/Leaf", "urn:typebox:root:Root"),
      new URL("../Leaf", "https://example.test/group/Root"),
    ].map(({ href, pathname, hash }) => ({ href, pathname, hash }));

    expect(proof.urls).toEqual(oracle);
    expect(proof).toMatchObject({
      plain: true,
      canParse: [false, true, true, true],
      anchor: true,
      anchorRefusal: false,
      recursive: true,
      recursiveRefusal: false,
      fragment: true,
      fragmentRefusal: false,
    });
  });
});
const START_POSITION_OPTION = descriptorById(CIV7_MAP_OPTION_DESCRIPTORS, "StartPosition");
const FORGED_MAP_OPTION = {
  configurationGroup: "Map",
  parameterId: "ForgedMapOption",
  cardinality: "scalar",
  valueKind: "string",
  physicalProjections: {
    configuration: { key: "ForgedMapOption", encoding: "literal" },
    authoredValue: { key: "ForgedMapOption" },
  },
  authoredValueRead: {
    kind: "configuration",
    key: "ForgedMapOption",
    source: "configuration-key",
  },
} as const;

const ProductInitialSetup = defineInitialSetup({
  id: "test/product",
  schema: Type.Object(
    {
      physical: Type.Object(
        {
          mapSeed: Type.Integer(),
          dimensions: Type.Object(
            { width: Type.Integer(), height: Type.Integer() },
            { additionalProperties: false }
          ),
          latitudeBounds: Type.Object(
            { topLatitude: Type.Number(), bottomLatitude: Type.Number() },
            { additionalProperties: false }
          ),
        },
        { additionalProperties: false }
      ),
      gameSeed: Type.Integer(),
      seaLevel: Type.String(),
    },
    { additionalProperties: false }
  ),
  physical: (value) => value.physical,
});

const CollidingPhysicalInitialSetup = defineInitialSetup({
  id: "mapgen/physical",
  schema: Type.Object(
    {
      physical: Type.Object(
        {
          mapSeed: Type.Integer(),
          dimensions: Type.Object(
            { width: Type.Integer(), height: Type.Integer() },
            { additionalProperties: false }
          ),
          latitudeBounds: Type.Object(
            { topLatitude: Type.Number(), bottomLatitude: Type.Number() },
            { additionalProperties: false }
          ),
        },
        { additionalProperties: false }
      ),
      marker: Type.Literal("custom"),
    },
    { additionalProperties: false }
  ),
  physical: (value) => value.physical,
});

declare const baseRecipe: RecipeModule<Readonly<Record<string, never>>>;
declare const productRecipe: RecipeModule<
  Readonly<Record<string, never>>,
  Readonly<Record<string, never>>,
  typeof ProductInitialSetup
>;
declare const collidingPhysicalRecipe: RecipeModule<
  Readonly<Record<string, never>>,
  Readonly<Record<string, never>>,
  typeof CollidingPhysicalInitialSetup
>;

const concreteProductRecipe = createRecipe({
  id: "concrete-product",
  initialSetup: ProductInitialSetup,
  stages: [],
  operations: {},
});

function mapDefinitionTypeAssertions(): void {
  map({
    ...metadata,
    id: "base",
    name: "Base",
    recipe: bindRecipe(baseRecipe),
  });

  // @ts-expect-error Textual id equality does not make a custom authority Core's branded base.
  map({
    ...metadata,
    id: "missing-colliding-projector",
    name: "Missing Colliding Projector",
    recipe: bindRecipe(collidingPhysicalRecipe),
  });

  map({
    ...metadata,
    id: "colliding-projector",
    name: "Colliding Projector",
    recipe: bindRecipe(collidingPhysicalRecipe),
    initialSetup: {
      requestedMapOptions: [],
      requestedGameOptions: [],
      requestedPlayerOptions: [],
      project: (capture) => ({
        physical: {
          mapSeed: capture.mapSeed,
          dimensions: capture.dimensions,
          latitudeBounds: capture.latitudeBounds,
        },
        marker: "custom",
      }),
    },
  });

  map({
    ...metadata,
    id: "product",
    name: "Product",
    recipe: bindRecipe(productRecipe),
    initialSetup: {
      requestedMapOptions: [START_POSITION_OPTION, MAP_SEA_LEVEL_OPTION],
      requestedGameOptions: [RULESET_OPTION],
      requestedPlayerOptions: [PLAYER_TEAM_OPTION],
      project: (capture) => {
        const firstMapKey: "StartPosition" = capture.options.map[0].key;
        const secondMapKey: "MapSeaLevel" = capture.options.map[1].key;
        const gameKey: "Ruleset" = capture.options.game[0].key;
        const playerKey: "PlayerTeam" = capture.options.player[0]!.options[0].key;
        if (capture.options.map[1].status === "available") {
          const seaLevel: string = capture.options.map[1].value;
          void seaLevel;
        }
        if (capture.options.game[0].status === "available") {
          const ruleset: string = capture.options.game[0].value;
          void ruleset;
        }
        void firstMapKey;
        void secondMapKey;
        void gameKey;
        void playerKey;
        return {
          physical: {
            mapSeed: capture.mapSeed,
            dimensions: capture.dimensions,
            latitudeBounds: capture.latitudeBounds,
          },
          gameSeed: capture.gameSeed,
          seaLevel: "normal",
        };
      },
    },
  });

  map({
    ...metadata,
    id: "concrete-product",
    name: "Concrete Product",
    recipe: bindRecipe(concreteProductRecipe),
    initialSetup: {
      requestedMapOptions: [],
      requestedGameOptions: [],
      requestedPlayerOptions: [],
      project: (capture) => ({
        physical: {
          mapSeed: capture.mapSeed,
          dimensions: capture.dimensions,
          latitudeBounds: capture.latitudeBounds,
        },
        gameSeed: capture.gameSeed,
        seaLevel: "normal",
      }),
    },
  });

  map({
    ...metadata,
    id: "forged-option",
    name: "Forged Option",
    recipe: bindRecipe(productRecipe),
    initialSetup: {
      // @ts-expect-error Map capture accepts only exact generated descriptor unions.
      requestedMapOptions: [FORGED_MAP_OPTION],
      requestedGameOptions: [],
      requestedPlayerOptions: [],
      project: (capture) => ({
        physical: {
          mapSeed: capture.mapSeed,
          dimensions: capture.dimensions,
          latitudeBounds: capture.latitudeBounds,
        },
        gameSeed: capture.gameSeed,
        seaLevel: "normal",
      }),
    },
  });

  // @ts-expect-error A recipe-owned initial setup requires its Civ7 capture projector.
  map({
    ...metadata,
    id: "missing-product-projector",
    name: "Missing Product Projector",
    recipe: bindRecipe(productRecipe),
  });

  map({
    ...metadata,
    id: "wrong-product-projector",
    name: "Wrong Product Projector",
    recipe: bindRecipe(productRecipe),
    initialSetup: {
      requestedMapOptions: [],
      requestedGameOptions: [],
      requestedPlayerOptions: [],
      // @ts-expect-error The projector must return the recipe's complete exact initial input.
      project: (capture) => ({
        physical: {
          mapSeed: capture.mapSeed,
          dimensions: capture.dimensions,
          latitudeBounds: capture.latitudeBounds,
        },
      }),
    },
  });
}

void mapDefinitionTypeAssertions;
