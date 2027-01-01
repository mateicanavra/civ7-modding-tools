import { isMapConfigId, type MapConfigEnvelope } from "@civ7/mapgen-config";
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
import {
  declarations,
  type HostDeclaration,
  type PackContribution,
  type ScriptBindings,
} from "./declarations.js";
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

function catalogScript(host: HostDeclaration, product: MapProduct, bindings?: ScriptBindings) {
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

function catalogMap(host: HostDeclaration, product: MapProduct, bindings?: ScriptBindings) {
  return {
    product,
    program: catalogScript(host, product, bindings),
    disabledParameters: host.disabledParameters,
  };
}

function projectPlan(
  host: HostDeclaration,
  configs: readonly MapConfigEnvelope[]
): GeneratedFilePlan {
  return buildMapModFilePlan({
    ...host.contributions,
    module: host.module,
    maps: configs.map((config) => catalogMap(host, host.definition.select(config))),
  });
}

/** A standalone release of explicitly selected envelopes, independent of project Save. */
export function buildMapPackFilePlan({
  module,
  configs,
}: Readonly<{
  module: Readonly<{
    id: string;
    version: number;
    name: string;
    description: string;
    authors: string;
  }>;
  configs: readonly MapConfigEnvelope[];
}>): GeneratedFilePlan {
  const { id, version, name, description, authors } = module;
  if (!isMapConfigId(id)) throw Error(`Invalid map pack ID: ${id}`);
  if (id === STUDIO_RUN_MOD_ID || declarations.some((host) => host.module.id === id))
    throw Error(`Map pack ID conflicts with existing module: ${id}`);
  if (declarations.some((host) => host.installId === id))
    throw Error(`Map pack ID conflicts with existing installation folder: ${id}`);
  if (!name.trim() || !description.trim() || !authors.trim() || !configs.length)
    throw Error(`Map pack ${id} needs a name, description, authors and at least one map.`);

  // Canonical IDs never contain adjacent separators. Keep the pack/member boundary unique.
  const namespace = `CIV7_PACK_${id.toUpperCase().replaceAll("-", "_")}`;
  const recipes = new Map<string, string>();
  const labels = new Map<string, string>();
  const contributions = new Map<HostDeclaration, PackContribution>();
  const maps = configs.map((config) => {
    const host = declarations.find((entry) => entry.definition.recipe.id === config.recipe);
    if (!host) throw Error(`Unknown map recipe ${config.recipe} for ${config.id}`);
    const product = host.definition.select(config);
    const previous = recipes.get(product.id);
    if (previous)
      throw Error(`Duplicate pack map ID ${product.id} in ${previous} and ${config.recipe}`);
    recipes.set(product.id, config.recipe);
    const label = product.name.trim();
    const other = labels.get(label);
    if (other)
      throw Error(
        `Pack maps ${other} and ${product.id} share the name "${label}". Rename one map before building ${id}.`
      );
    labels.set(label, product.id);
    const contribution = contributions.get(host) ?? host.pack?.(namespace) ?? {};
    contributions.set(host, contribution);
    return {
      ...catalogMap(host, product, contribution.bindings),
      tag: `LOC_${namespace}__${product.id.toUpperCase().replaceAll("-", "_")}`,
      label: {
        name: `${name} — ${label}`,
        description: product.description,
        sortIndex: product.sortIndex,
      },
    };
  });
  const selected = [...contributions.values()];
  return buildMapModFilePlan({
    module: {
      id,
      version,
      properties: { name, description, authors, package: "Mod" },
      dependencies: [{ id: "base-standard", title: "LOC_MODULE_BASE_STANDARD_NAME" }],
    },
    maps,
    gameData: selected.flatMap((source) => source.gameData ?? []),
    extraText: selected.flatMap((source) => source.extraText ?? []),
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
