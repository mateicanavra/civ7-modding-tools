import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import { sha256Hex, stableStringify } from "@civ7/mapgen-core";
import type { MapProduct } from "@civ7/mapgen-game";
import { buildMapModFilePlan, buildMapModRegistration } from "@civ7/mapgen-game/registration";
import { studioDraftSetup } from "@civ7/mapgen-game/setup";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import {
  canonicalSortedJson,
  parseStudioRunGenerationManifest,
  runCorrelationForManifest,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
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
import { controllerHazardFiles, layout, standardHost } from "./products/standard.js";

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

function catalogScript(
  host: HostDeclaration,
  product: MapProduct,
  bindings?: HostDeclaration["draftBindings"]
) {
  const config = product.envelope;
  return renderMapScript(programFor(host), {
    kind: "catalog",
    ...bindings,
    config,
    configHash: digest(config.config),
    envelopeHash: digest(config),
  });
}

const uiScripts = { shell: "ui/shell.js", game: "ui/game.js" } as const;

function starterProduct() {
  const earthlike = standardMapConfigs.find(({ id }) => id === "swooper-earthlike");
  if (!earthlike) throw Error("The shipped Swooper catalog is missing Earthlike.");
  return standardHost.definition.select(earthlike);
}

/** Static host files can be verified without recompiling UI or rendering a draft. */
export function studioControllerRegistration(): Readonly<{
  modId: string;
  files: readonly Readonly<{ relativePath: string; content: string }>[];
  uiPaths: readonly string[];
  scriptPath: string;
}> {
  const { files } = buildMapModRegistration({
    configPath: layout.configPath,
    textPath: layout.textPath,
    ...controllerHazardFiles,
    uiScripts,
    criteriaId: "always",
    module: {
      id: STUDIO_RUN_MOD_ID,
      version: 1,
      properties: {
        name: "Civ VII Controller",
        description: "Play a map from Studio and run guarded game operations.",
        authors: "Civ VII Modding Tools",
      },
    },
    maps: [
      {
        product: starterProduct(),
        label: {
          name: "Studio Map",
          description: "Play the latest map sent from Studio. Starts with Swooper Earthlike.",
          sortIndex: 504,
        },
        tag: "LOC_CIV7_CONTROLLER_STUDIO_MAP",
        scriptPath: STUDIO_RUN_MAP_SCRIPT_PATH,
      },
    ],
  });
  return {
    modId: STUDIO_RUN_MOD_ID,
    files,
    uiPaths: Object.values(uiScripts),
    scriptPath: STUDIO_RUN_MAP_SCRIPT_PATH,
  };
}

/** Only the Controller build assembles the full add-on, including the initial playable script. */
export function buildStudioControllerModFilePlan(
  ui: Readonly<{ shell: string; game: string }>
): GeneratedFilePlan {
  const host = studioControllerRegistration();
  const modules = (["shell", "game"] as const).map((realm) => {
    if (!ui[realm].trim()) throw Error("Missing Controller UI module for " + realm);
    return { relativePath: uiScripts[realm], content: ui[realm] };
  });
  return {
    files: [
      ...host.files,
      ...modules,
      {
        relativePath: host.scriptPath,
        content: catalogScript(standardHost, starterProduct(), standardHost.draftBindings),
      },
    ],
    exclusiveSets: [],
  };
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
  const content =
    studioRunMapScriptHeader(runCorrelation.generationManifestDigest) +
    renderMapScript(programFor(host), {
      kind: "run",
      config,
      seed,
      runCorrelation,
      ...host.draftBindings,
    });
  return { files: [{ relativePath: STUDIO_RUN_MAP_SCRIPT_PATH, content }], exclusiveSets: [] };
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
        dependencyModIds: readonly [];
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
        modId: STUDIO_RUN_MOD_ID,
        scriptPath: STUDIO_RUN_MAP_SCRIPT_PATH,
        mapScript: `{${STUDIO_RUN_MOD_ID}}/${STUDIO_RUN_MAP_SCRIPT_PATH}`,
        dependencyModIds: [],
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
