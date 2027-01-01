import { expect } from "bun:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";
import { build } from "esbuild";

const textEncoderBannerMarker = "Swooper map-script TextEncoder compatibility";

/**
 * Proves the final map script satisfies the bounded loader and syntax contract
 * of Civ7's embedded V8. This intentionally observes only runtime imports,
 * TypeBox's known host hazards, and the pre-evaluation TextEncoder bootstrap;
 * it is not a general lint pass over generated output.
 */
export async function expectCiv7MapScriptCompatibility(
  script: string,
  label: string,
  source = script
): Promise<void> {
  const parsed = await build({
    stdin: { contents: script, loader: "js", sourcefile: label },
    bundle: true,
    external: ["*"],
    format: "esm",
    platform: "neutral",
    write: false,
    metafile: true,
    logLevel: "silent",
  });
  const imports = Object.values(parsed.metafile.outputs).flatMap((output) => output.imports);

  expect(
    imports.filter(
      (entry) => entry.kind !== "import-statement" || !entry.path.startsWith("/base-standard/")
    ),
    `${label} contains an import Civ7's map loader cannot resolve`
  ).toEqual([]);
  // Authored data can contain text that resembles code. Only scan executable bytes.
  expect(
    source.match(/\\[pP]\{/g) ?? [],
    `${label} contains a Unicode-property regular expression Civ7 cannot parse`
  ).toEqual([]);
  expect(
    source.match(/new\s+URL\s*\(/g) ?? [],
    `${label} constructs the Web URL API omitted by Civ7's MapGeneration isolate`
  ).toEqual([]);
  expect(
    source.match(/\bURL\.canParse\s*\(/g) ?? [],
    `${label} calls URL.canParse outside the private TypeBox implementation`
  ).toEqual([]);
  expect(source.split(textEncoderBannerMarker).length - 1, `${label} banner count`).toBe(1);
  const installationSites = Array.from(source.matchAll(/globalThis\.TextEncoder\s*=(?!=)/g));
  expect(installationSites.length, `${label} TextEncoder installation count`).toBe(1);

  const installationIndex = installationSites[0]?.index ?? -1;
  const useSites = Array.from(source.matchAll(/new\s+(?:globalThis\.)?TextEncoder\s*\(/g));
  for (const use of useSites) {
    expect(
      installationIndex,
      `${label} constructs TextEncoder before installing the compatibility surface`
    ).toBeLessThan(use.index);
  }
}

// Only link native names. Registration must finish before any game operation runs.
const nativeExports: Record<string, string[]> = {
  "/base-standard/maps/map-globals.js": [
    "g_PolarWaterRows",
    "g_RequiredBufferBetweenMajorStarts",
    "g_DesiredBufferBetweenMajorStarts",
  ],
  "/base-standard/scripts/hex-map.js": ["HexMap", "HexTileDesc"],
  "/base-standard/scripts/voronoi-types.js": [
    "TerrainType",
    "BiomeType",
    "FeatureType",
    "WrapType",
  ],
  "/base-standard/scripts/voronoi-utils.js": ["VoronoiUtils"],
  "/base-standard/scripts/player-areas.js": ["CreateMajorPlayerAreas", "CreatePlayerRegions"],
  "/base-standard/maps/assign-advanced-start-region.js": ["assignAdvancedStartRegions"],
  "/base-standard/maps/assign-starting-plots.js": [
    "assignStartPositions",
    "chooseStartSectors",
    "assignStartPositionsFromHexMap",
  ],
  "/base-standard/maps/discovery-generator.js": ["generateDiscoveries"],
  "/base-standard/maps/elevation-terrain-generator.js": ["expandCoasts", "generateLakes"],
  "/base-standard/maps/feature-biome-generator.js": ["addFeatures", "designateBiomes"],
  "/base-standard/maps/map-utilities.js": ["needHumanNearEquator"],
  "/base-standard/maps/resource-generator.js": [],
  "/base-standard/maps/resource-placement-common.js": [],
  "/base-standard/maps/snow-generator.js": ["generateSnow"],
};

export async function evaluateMapRegistration(script: string): Promise<unknown> {
  const hooks: string[] = [];
  const context = createContext({
    engine: {
      on(event: string, handler: unknown) {
        expect(typeof handler).toBe("function");
        hooks.push(event);
      },
    },
  });
  const entry = new SourceTextModule(script, { context });
  await entry.link((specifier) => {
    const names = nativeExports[specifier];
    if (!names) throw Error(`Unexpected map import: ${specifier}`);
    return new SyntheticModule(names, () => {}, { context });
  });
  await entry.evaluate();
  expect(hooks.sort()).toEqual(["GenerateMap", "RequestMapInitData"]);
  return Reflect.get(entry.namespace, "default");
}
