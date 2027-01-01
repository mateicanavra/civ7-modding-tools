import { assessCiv7SignedIntSeed } from "@civ7/map-policy/setup";
import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import { sha256Hex, stableStringify } from "@civ7/mapgen-core";
import type { MapProduct } from "@civ7/mapgen-game";
import { buildMapModFilePlan } from "@civ7/mapgen-game/registration";
import { studioDraftSetup } from "@civ7/mapgen-game/setup";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import {
  canonicalSortedJson,
  parseStudioRunGenerationManifest,
  runCorrelationForManifest,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  type StudioRunGenerationManifest,
  studioRunMapScriptHeader,
} from "@civ7/studio-run-workspace";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import {
  type ValidatedMapConfig,
  validateCanonicalMapConfig,
} from "@swooper/swooper-physics/standard/map-config";
import { declarations, type HostDeclaration } from "./declarations.js";
import type { MapScriptInput } from "./map-script/input.js";
import { companion, layout, standardHost, studioMap } from "./products/standard.js";

// Bound by the package build in the emitted module. No runtime file or compiler access.
declare const __mapPrograms: ReadonlyMap<string, string>;

function programFor(host: HostDeclaration): string {
  const id = host.definition.recipe.id;
  const program = __mapPrograms.get(id);
  if (!program) throw Error(`Missing compiled program for ${id}.`);
  return program;
}

function renderMapScript(program: string, input: MapScriptInput): string {
  // Keep authored text in a single JSON literal, including Unicode line separators.
  const literal = JSON.stringify(canonicalSortedJson(input))
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
  return `const __mapInput = JSON.parse(${literal});\n${program}`;
}

function digest(value: unknown) {
  return sha256Hex(stableStringify(value));
}

function catalogScript(host: HostDeclaration, product: MapProduct) {
  const config = product.envelope;
  return renderMapScript(programFor(host), {
    kind: "catalog",
    config,
    configHash: digest(config.config),
    envelopeHash: digest(config),
  });
}

/** One registration is preloaded in the shell. A draft replaces its script only. */
function studioMapPlan(product: MapProduct, program: string): GeneratedFilePlan {
  return buildMapModFilePlan({
    ...layout,
    module: companion,
    exclusiveSets: [{ relativeDir: ".source/maps", fileExtension: ".ts" }],
    maps: [
      {
        product,
        program,
        label: studioMap,
        tag: studioMap.tag,
        scriptPath: STUDIO_RUN_MAP_SCRIPT_PATH,
      },
    ],
  });
}

function draftPlan(
  host: HostDeclaration,
  manifest: StudioRunGenerationManifest
): GeneratedFilePlan {
  const verified = parseStudioRunGenerationManifest(manifest);
  const { canonicalConfig, seed } = verified.payload.launchEnvelope;
  if (canonicalConfig.recipe !== host.definition.recipe.id)
    throw Error(
      `Run recipe envelope must be ${host.definition.recipe.id}; got ${canonicalConfig.recipe}.`
    );
  const product = host.definition.select(canonicalConfig);
  const config = product.envelope;
  const runCorrelation = runCorrelationForManifest(verified);
  if (digest(config) !== runCorrelation.canonicalConfigDigest)
    throw Error("Studio run canonical config digest does not match the launch config.");
  if (!assessCiv7SignedIntSeed(seed).ok)
    throw Error("Run manifest seed must be a supported integer.");
  return studioMapPlan(
    product,
    studioRunMapScriptHeader(runCorrelation.generationManifestDigest) +
      renderMapScript(programFor(host), { kind: "run", config, seed, runCorrelation })
  );
}

function projectPlan(
  host: HostDeclaration,
  configs: readonly MapConfigEnvelope[]
): GeneratedFilePlan {
  return buildMapModFilePlan({
    ...host.contributions,
    module: host.module,
    maps: configs.map((config) => {
      const product = host.definition.select(config);
      return {
        product,
        program: catalogScript(host, product),
        disabledParameters: host.disabledParameters,
      };
    }),
  });
}

export type MapHost = Readonly<{
  recipeId: string;
  project: Readonly<{
    directory: string;
    modId: string;
    memberIds: readonly string[];
    plan: (configs: readonly MapConfigEnvelope[]) => GeneratedFilePlan;
  }>;
  draft: typeof studioDraftSetup &
    Readonly<{
      registration: Readonly<{
        modId: string;
        scriptPath: string;
        mapScript: string;
        dependencyModIds: readonly [string];
      }>;
      plan: (manifest: StudioRunGenerationManifest) => GeneratedFilePlan;
    }>;
}>;

function declareHost(host: HostDeclaration): MapHost {
  return {
    recipeId: host.definition.recipe.id,
    project: {
      directory: host.directory,
      modId: host.installId ?? host.module.id,
      memberIds: host.memberIds,
      plan: (configs) => projectPlan(host, configs),
    },
    draft: {
      ...studioDraftSetup,
      registration: {
        modId: companion.id,
        scriptPath: STUDIO_RUN_MAP_SCRIPT_PATH,
        mapScript: `{${companion.id}}/${STUDIO_RUN_MAP_SCRIPT_PATH}`,
        dependencyModIds: [companion.dependencies[0].id],
      },
      plan: (manifest) => draftPlan(host, manifest),
    },
  };
}

export const mapHosts: readonly MapHost[] = Object.freeze(declarations.map(declareHost));

/** Preserve the release app's filename validation before selecting the declared product. */
export function buildSwooperCatalogModFilePlan(
  options: Readonly<{ configs: readonly ValidatedMapConfig[] }>
): GeneratedFilePlan {
  return projectPlan(
    standardHost,
    options.configs.map(
      ({ fileName, canonicalConfig }) =>
        validateCanonicalMapConfig({ fileName, raw: canonicalConfig }).canonicalConfig
    )
  );
}

export function buildSwooperStudioMapModFilePlan(): GeneratedFilePlan {
  const earthlike = standardMapConfigs.find(({ id }) => id === "swooper-earthlike");
  if (!earthlike) throw Error("The shipped Swooper catalog is missing Earthlike.");
  const product = standardHost.definition.select(earthlike);
  return studioMapPlan(product, catalogScript(standardHost, product));
}
