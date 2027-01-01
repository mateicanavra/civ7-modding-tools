import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterEach, describe, expect, test } from "vitest";
import type { DeclarationEdge, DeclarationEmission } from "../../src/declaration-emit.js";
import {
  CIV7_MAP_SCRIPT_MODULE_ROOT_IDS,
  projectGameUiModuleResolution,
  projectMapScriptModuleResolution,
} from "../../src/module-resolution.js";

const roots: string[] = [];
const repoRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "../../../..");
const apiRoot = join(repoRoot, "packages/civ7-game-api");

async function tempRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "civ7-map-resolution-"));
  roots.push(root);
  return root;
}

type DeclarationShard = DeclarationEmission["shards"][number];

function declarationEdge(
  fromVirtualId: string,
  targetVirtualId: string,
  status: "declaration" | "compiled-only" | "unresolved" = "declaration"
): DeclarationEdge {
  return {
    fromVirtualId,
    originalSpecifier: targetVirtualId,
    rewrittenSpecifier: targetVirtualId,
    targetVirtualId,
    status,
  };
}

function shard(
  virtualId: string,
  options: {
    readonly edges?: readonly DeclarationEdge[];
    readonly globalAugmentationCount?: number;
  } = {}
): DeclarationShard {
  const stem = virtualId.slice(1).replaceAll("/", "__").replace(/\.js$/, "");
  return {
    virtualId,
    outputFileName: `${stem}.d.ts`,
    evidenceKind: "embedded-typescript",
    sourcePath: `${stem}.ts`,
    text: "export {};\n",
    diagnostics: [],
    edges: options.edges ?? [],
    runtimeStylesheetImports: [],
    anyKeywordCount: 0,
    globalAugmentationCount: options.globalAugmentationCount ?? 0,
  };
}

function rootShards(overrides: ReadonlyMap<string, DeclarationShard> = new Map()) {
  return CIV7_MAP_SCRIPT_MODULE_ROOT_IDS.map(
    (virtualId) => overrides.get(virtualId) ?? shard(virtualId)
  );
}

function diagnosticsText(diagnostics: readonly ts.Diagnostic[]): string {
  return ts.formatDiagnostics(diagnostics, {
    getCanonicalFileName: (fileName) => fileName,
    getCurrentDirectory: () => repoRoot,
    getNewLine: () => "\n",
  });
}

function parseProject(configPath: string): ts.ParsedCommandLine {
  const loaded = ts.readConfigFile(configPath, ts.sys.readFile);
  if (loaded.error !== undefined) throw new Error(diagnosticsText([loaded.error]));
  return ts.parseJsonConfigFileContent(
    loaded.config,
    ts.sys,
    dirname(configPath),
    undefined,
    configPath
  );
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("Civ7 map-script module resolution", () => {
  test("selects only explicit roots and their declaration closure", () => {
    const dependencyId = "/base-standard/scripts/closure-dependency.js";
    const rootId = CIV7_MAP_SCRIPT_MODULE_ROOT_IDS[0];
    const face = projectMapScriptModuleResolution({
      shards: [
        ...rootShards(
          new Map([[rootId, shard(rootId, { edges: [declarationEdge(rootId, dependencyId)] })]])
        ),
        shard(dependencyId),
        shard("/base-standard/maps/unselected.js"),
      ],
    });

    expect(face.rootIds).toEqual(CIV7_MAP_SCRIPT_MODULE_ROOT_IDS);
    expect(face.modules.map((module) => module.virtualId)).toEqual(
      [...CIV7_MAP_SCRIPT_MODULE_ROOT_IDS, dependencyId].sort()
    );
    expect(face.config.compilerOptions.paths[dependencyId]).toEqual([
      "./generated/modules/base-standard__scripts__closure-dependency.d.ts",
    ]);
    expect(face.config.compilerOptions.paths["/base-standard/maps/unselected.js"]).toBeUndefined();
    expect("baseUrl" in face.config.compilerOptions).toBe(false);
  });

  test("refuses unresolved declaration edges and global augmentations", () => {
    const rootId = CIV7_MAP_SCRIPT_MODULE_ROOT_IDS[0];
    const unresolved = shard(rootId, {
      edges: [declarationEdge(rootId, "/base-standard/maps/missing.js", "unresolved")],
    });
    expect(() =>
      projectMapScriptModuleResolution({
        shards: rootShards(new Map([[rootId, unresolved]])),
      })
    ).toThrow("refuses unresolved edge");

    expect(() =>
      projectMapScriptModuleResolution({
        shards: rootShards(new Map([[rootId, shard(rootId, { globalAugmentationCount: 1 })]])),
      })
    ).toThrow("refuses global augmentation");
  });

  test("resolves every real absolute import through the exported TS6 config and no unlisted id", async () => {
    expect(ts.version).toBe("6.0.3");
    const root = await tempRoot();
    const packageDirectory = join(root, "node_modules/@civ7");
    await mkdir(packageDirectory, { recursive: true });
    await symlink(apiRoot, join(packageDirectory, "game-api"), "dir");
    await writeJson(join(root, "package.json"), { type: "module" });
    await writeFile(
      join(root, "globals.d.ts"),
      [
        "type float2 = { x: number; y: number };",
        "type float3 = { x: number; y: number; z: number };",
        "type float4 = { x: number; y: number; z: number; w: number };",
        "type TerrainType = number;",
        "type BiomeType = number;",
        "type FeatureType = number;",
        "type ResourceType = number;",
        // Native engine ambient, opaque here: this fixture tests resolution, not its fields.
        "interface MapInitializationParams { readonly __nativeMapInitializationParams: unique symbol }",
        "type ContinentTypes = number;",
        "interface ResourceDefinition { readonly __nativeResourceDefinition: unique symbol }",
        "interface ContinentBoundary { west: number; east: number; south: number; north: number }",
        "interface ParameterSpecGroup { readonly [key: string]: unknown }",
        "",
      ].join("\n")
    );
    await writeFile(
      join(root, "positive.ts"),
      [
        'import * as mapGlobals from "/base-standard/maps/map-globals.js";',
        'import { assignAdvancedStartRegions } from "/base-standard/maps/assign-advanced-start-region.js";',
        'import { assignStartPositions, assignStartPositionsFromHexMap, chooseStartSectors } from "/base-standard/maps/assign-starting-plots.js";',
        'import { generateDiscoveries } from "/base-standard/maps/discovery-generator.js";',
        'import { expandCoasts, generateLakes } from "/base-standard/maps/elevation-terrain-generator.js";',
        'import { addFeatures, designateBiomes } from "/base-standard/maps/feature-biome-generator.js";',
        'import { needHumanNearEquator } from "/base-standard/maps/map-utilities.js";',
        'import * as resourceGenerator from "/base-standard/maps/resource-generator.js";',
        'import * as resources from "/base-standard/maps/resource-placement-common.js";',
        'import { generateSnow } from "/base-standard/maps/snow-generator.js";',
        'import { HexMap, HexTileDesc } from "/base-standard/scripts/hex-map.js";',
        'import { CreateMajorPlayerAreas, CreatePlayerRegions } from "/base-standard/scripts/player-areas.js";',
        'import { TerrainType, BiomeType, FeatureType, WrapType } from "/base-standard/scripts/voronoi-types.js";',
        'import { VoronoiUtils } from "/base-standard/scripts/voronoi-utils.js";',
        // A map consumer needs these exports even when the declarations are only transitive.
        "declare const width: number, height: number, players: number, hashes: ResourceType[];",
        "const world = new HexMap();",
        "world.initFromTiles(width, height, () => {",
        "  const tile = new HexTileDesc();",
        "  tile.playerLandmassId = 1;",
        "  tile.terrainType = TerrainType.Flat;",
        "  tile.biomeType = BiomeType.Grassland;",
        "  tile.featureType = FeatureType.None;",
        "  return tile;",
        "});",
        "world.writeToTerrainBuilder();",
        "const regions = CreatePlayerRegions(world, players);",
        "CreateMajorPlayerAreas(world, regions, tile => tile.coord.x, { wrap: WrapType.WrapX, width });",
        "const region: number = world.getTiles()[0][0].majorPlayerRegionId;",
        "const starts = assignStartPositionsFromHexMap(world);",
        "generateDiscoveries(width, height, starts, mapGlobals.g_PolarWaterRows);",
        "const spacing: number[] = [mapGlobals.g_RequiredBufferBetweenMajorStarts, mapGlobals.g_DesiredBufferBetweenMajorStarts];",
        "const pool = resources.prepareResourceSet(hashes);",
        "const context = resources.buildPlacementContext(width, height);",
        "const { metrics } = resources.buildBlueNoiseWindows(context, pool, {",
        "  densityTarget: resources.DENSITY_TARGET, maxDensity: resources.MAX_DENSITY,",
        "});",
        "const eligible = pool.resolvedValidBiomes.filter(row =>",
        "  row.weight > 0 && row.tileGroupId === context.tileIdCache[0] &&",
        "  (!row.adjacentToLand || context.adjToLandCache[0] === 1)",
        ");",
        "for (const id of pool.activeResourceIndices) {",
        "  const candidate: boolean = eligible.some(row => row.resourceIdx === id);",
        "  const desired: number = metrics.resourceDesiredCount[id];",
        "  const minimum: number = metrics.resourceMinimumPerLandmass[id];",
        "  const allowed: boolean = resources.isResourceAllowedOnLandmass(",
        "    pool.resourceAssignedLandmass[id], context.regionIdCache[0], resources.NUM_LANDMASS_GROUPS",
        "  );",
        "}",
        "void [",
        "  assignAdvancedStartRegions,",
        "  assignStartPositions,",
        "  chooseStartSectors,",
        "  expandCoasts,",
        "  generateLakes,",
        "  addFeatures,",
        "  designateBiomes,",
        "  needHumanNearEquator,",
        "  resourceGenerator,",
        "  generateSnow,",
        "  VoronoiUtils,",
        "];",
        "",
      ].join("\n")
    );
    const compilerOptions = {
      strict: true,
      noEmit: true,
      target: "ES2022",
      module: "NodeNext",
      moduleResolution: "NodeNext",
      types: [],
    };
    const positiveConfigPath = join(root, "tsconfig.json");
    await writeJson(positiveConfigPath, {
      extends: "@civ7/game-api/map-resolution",
      compilerOptions,
      files: ["globals.d.ts", "positive.ts"],
    });

    const positive = parseProject(positiveConfigPath);
    expect(diagnosticsText(positive.errors)).toBe("");
    expect(positive.options.baseUrl).toBeUndefined();
    expect(positive.options.skipLibCheck).not.toBe(true);
    const positiveProgram = ts.createProgram({
      rootNames: positive.fileNames,
      options: positive.options,
      projectReferences: positive.projectReferences,
    });
    expect(diagnosticsText(ts.getPreEmitDiagnostics(positiveProgram))).toBe("");

    const generatedConfig = JSON.parse(
      await readFile(join(apiRoot, "src/map-resolution.json"), "utf8")
    ) as { compilerOptions: { paths: Record<string, readonly [string]> } };
    const mappedShards = Object.values(generatedConfig.compilerOptions.paths).map(
      ([declaration]) => declaration
    );
    expect(Object.keys(generatedConfig.compilerOptions.paths)).toHaveLength(31);
    expect(Object.keys(generatedConfig.compilerOptions.paths).some((id) => id.includes("*"))).toBe(
      false
    );
    for (const declaration of mappedShards) {
      expect(
        positiveProgram
          .getSourceFiles()
          .some((sourceFile) => sourceFile.fileName.endsWith(declaration.slice(1)))
      ).toBe(true);
    }

    const unlistedId = "/base-standard/maps/natural-wonder-generator.js";
    const gameUiId = "/core/ui/context-manager/context-manager.js";
    expect(generatedConfig.compilerOptions.paths[unlistedId]).toBeUndefined();
    await access(
      join(
        apiRoot,
        "src/generated/modules/Base__modules__base-standard__maps__natural-wonder-generator.d.ts"
      )
    );
    await writeFile(
      join(root, "negative.ts"),
      [
        `import { unlisted } from "${unlistedId}";`,
        `import { ContextManager } from "${gameUiId}";`,
        "void [unlisted, ContextManager];",
      ].join("\n")
    );
    const negativeConfigPath = join(root, "tsconfig.negative.json");
    await writeJson(negativeConfigPath, {
      extends: "@civ7/game-api/map-resolution",
      compilerOptions,
      files: ["globals.d.ts", "negative.ts"],
    });
    const negative = parseProject(negativeConfigPath);
    expect(diagnosticsText(negative.errors)).toBe("");
    expect(negative.options.baseUrl).toBeUndefined();
    expect(negative.options.skipLibCheck).not.toBe(true);
    const negativeProgram = ts.createProgram({
      rootNames: negative.fileNames,
      options: negative.options,
      projectReferences: negative.projectReferences,
    });
    const negativeDiagnostics = ts.getPreEmitDiagnostics(negativeProgram);
    expect(negativeDiagnostics.map((diagnostic) => diagnostic.code)).toEqual([2307, 2307]);
    expect(diagnosticsText(negativeDiagnostics)).toContain(unlistedId);
    expect(diagnosticsText(negativeDiagnostics)).toContain(gameUiId);
  });
});

describe("Civ7 game UI module resolution", () => {
  const context = "/core/ui/context-manager/context-manager.js";
  const input = "/core/ui/input/input-support.js";
  const game = { realm: "game", moduleIds: [context, input] } as const;

  test("limits the selected closure to game declarations and the known UI event augmentation", () => {
    const root = shard(context, { edges: [declarationEdge(context, input)] });
    const dependency = shard(input, { globalAugmentationCount: 1 });
    const declarations = { shards: [dependency, shard("/core/ui/unselected.js"), root] };
    const resolution = projectGameUiModuleResolution(declarations, game);
    expect(resolution.rootIds).toEqual([context]);
    expect(Object.keys(resolution.config.compilerOptions.paths)).toEqual([context, input]);
    expect(() => projectGameUiModuleResolution(declarations, { ...game, realm: "shell" })).toThrow(
      "requires the game realm"
    );
    expect(() =>
      projectGameUiModuleResolution(declarations, { ...game, moduleIds: [context] })
    ).toThrow("outside the game realm");
    expect(() =>
      projectGameUiModuleResolution(
        { shards: [root, { ...dependency, globalAugmentationCount: 2 }] },
        game
      )
    ).toThrow("refuses global augmentation");
    expect(() => projectGameUiModuleResolution({ shards: [root] }, game)).toThrow("has no shard");
    expect(() =>
      projectGameUiModuleResolution(
        { shards: [shard(context, { edges: [declarationEdge(context, input, "compiled-only")] })] },
        game
      )
    ).toThrow("refuses compiled-only edge");
    const mapRoot = CIV7_MAP_SCRIPT_MODULE_ROOT_IDS[0];
    expect(() =>
      projectMapScriptModuleResolution({
        shards: [
          ...rootShards(
            new Map([[mapRoot, shard(mapRoot, { edges: [declarationEdge(mapRoot, input)] })]])
          ),
          dependency,
        ],
      })
    ).toThrow("refuses global augmentation");
  });

  test("resolves the real game activity signature and preserves incomplete declarations", async () => {
    const root = await tempRoot();
    await mkdir(join(root, "node_modules/@civ7"), { recursive: true });
    await symlink(apiRoot, join(root, "node_modules/@civ7/game-api"), "dir");
    await writeJson(join(root, "package.json"), { type: "module" });
    const consumer = join(root, "consumer.ts");
    await writeFile(
      consumer,
      [
        'import type { ContextManager } from "/core/ui/context-manager/context-manager.js";',
        "type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;",
        "type Active = typeof ContextManager.isGameActive;",
        "const exact: Same<Active, () => boolean> = true;",
        "// @ts-expect-error The return of noUserInput is unresolved and must not serve as boolean evidence.",
        "const untyped: Same<ReturnType<typeof ContextManager.noUserInput>, boolean> = true;",
        "// @ts-expect-error No fallback to an untyped receiver.",
        "type Misspelled = typeof ContextManager.isGameActiv;",
        "// @ts-expect-error A map support module must stay outside the game UI resolution.",
        'import type * as MapSupport from "/base-standard/maps/map-globals.js";',
      ].join("\n")
    );
    const config = join(root, "tsconfig.json");
    await writeJson(config, {
      extends: "@civ7/game-api/app-ui-game-resolution",
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: "ES2022",
        module: "NodeNext",
        types: [],
      },
      files: ["consumer.ts"],
    });
    const parsed = parseProject(config);
    expect(diagnosticsText(parsed.errors)).toBe("");
    expect(Object.keys(parsed.options.paths ?? {})).toEqual([context, input]);
    expect(parsed.options.skipLibCheck).not.toBe(true);
    const program = ts.createProgram(parsed.fileNames, parsed.options);
    // The selected method is explicit. Keep unrelated missing engine names visible.
    const diagnostics = ts.getPreEmitDiagnostics(program);
    const missingNames = diagnostics.map((diagnostic) => {
      if (
        diagnostic.code !== 2304 ||
        !diagnostic.file?.isDeclarationFile ||
        diagnostic.start === undefined ||
        diagnostic.length === undefined
      ) {
        return diagnosticsText([diagnostic]);
      }
      return diagnostic.file.text.slice(diagnostic.start, diagnostic.start + diagnostic.length);
    });
    expect(missingNames.sort()).toEqual([
      "InputActionStatuses",
      "InputActionStatuses",
      "InputActionStatuses",
      "InputNavigationAction",
      "InputNavigationAction",
      "PlayerId",
      "PlayerId",
      "UIViewChangeMethod",
      "UIViewChangeMethod",
    ]);
  });
});
