import {
  type ModInfo,
  renderEnglishText,
  renderModInfo,
  escapeXml as xmlEscape,
} from "@civ7/mod-format";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import {
  type CatalogRevision,
  type RunCorrelation,
  STUDIO_CATALOG_DIRECTORY,
  STUDIO_RUN_MAP_ROW_ID,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
  studioRunMapScriptHeader,
} from "@civ7/studio-run-workspace";
import type { MapConfigId } from "@swooper/mapgen-config";
import { SWOOPER_MAPS_MOD_DEFINITION } from "@swooper/swooper-physics/mod-definition";
import { CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS } from "@swooper/swooper-physics/standard/civ7-plot-effects";
import {
  canonicalMapConfigContentDigest,
  canonicalMapConfigDigest,
  type StandardMapConfigEnvelope,
  type ValidatedMapConfig,
} from "@swooper/swooper-physics/standard/map-config";

/** An unselected Studio build is inspectable, but does not authorize an install. */
export function savedMapRevision(
  configId: string | undefined,
  sourceSha256: string | undefined
): CatalogRevision | null {
  if (configId === undefined && sourceSha256 === undefined) return null;
  if (!configId || !sourceSha256 || !/^[a-f0-9]{64}$/.test(sourceSha256)) {
    throw new Error("Expected a saved map ID and source SHA-256.");
  }
  return { configId, sourceSha256 };
}

/** Nx assigns independent output trees to the ordinary release and the saved catalog. */
export function catalogStagingDirectory(studioDeploy: boolean): string {
  return studioDeploy ? STUDIO_CATALOG_DIRECTORY : "dist/mod";
}

/** Admitted config and correlation used to render one request-local Studio run mod. */
export type SwooperRunGeneratedModPlanInput = Readonly<{
  correlation: RunCorrelation;
  config: StandardMapConfigEnvelope;
  seed: number;
}>;

/** One compiled Civ7 map script paired with the admitted config that produced it. */
export type BundledSwooperMapScript = Readonly<{
  configId: MapConfigId;
  content: string;
}>;

function mapLocalizationTag(id: string, field: "name" | "description"): string {
  const suffix = field === "name" ? "NAME" : "DESCRIPTION";
  return `LOC_MAP_${id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_${suffix}`;
}

function moduleLocalizationTag(field: "name" | "description"): string {
  const suffix = field === "name" ? "NAME" : "DESCRIPTION";
  return `LOC_MODULE_${SWOOPER_MAPS_MOD_DEFINITION.id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_${suffix}`;
}

/** Renders one admitted catalog config as the virtual TypeScript entry compiled for Civ7. */
export function renderSwooperCatalogMapSource(config: ValidatedMapConfig): string {
  const canonicalConfig = config.canonicalConfig;
  const configHash = canonicalMapConfigContentDigest(canonicalConfig);
  const envelopeHash = canonicalMapConfigDigest(canonicalConfig);
  return `/**
 * Generated from the Swooper catalog config ${config.fileName}.
 * Do not edit by hand; rebuild the Swooper Physics mod application.
 */


import { createMap } from "./src/runtime/map-script/entrypoint.js";
import type { StandardMapConfigEnvelope } from "@swooper/swooper-physics/standard/map-config";
import standardRecipe, {
  projectStandardInitialSetup,
  STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS,
} from "@swooper/swooper-physics/standard";

// The file plan only receives an admitted immutable envelope; this assertion
// projects its serialized data without adding a second runtime admission path.
const mapConfig = ${JSON.stringify(canonicalConfig, null, 2)} as unknown as StandardMapConfigEnvelope;

export default createMap({
  ...mapConfig,
  recipe: standardRecipe,
  sourceConfigId: ${JSON.stringify(canonicalConfig.id)},
  configHash: ${JSON.stringify(configHash)},
  envelopeHash: ${JSON.stringify(envelopeHash)},
  config: mapConfig.config,
  initialSetup: {
    requestedMapOptions: STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS,
    requestedGameOptions: STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS,
    requestedPlayerOptions: STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS,
    project: projectStandardInitialSetup,
  },
});
`;
}

/**
 * Renders the virtual TypeScript entrypoint compiled into one request-local Studio run mod.
 * The generator bundles this source in memory; it is not part of the generated mod tree.
 */
export function renderSwooperRunMapSource(input: SwooperRunGeneratedModPlanInput): string {
  const config = input.config;
  return `/**
 * Generated from a Studio Run in Game generation manifest.
 * Do not edit by hand; re-run the manifest generator.
 */


import { createMap } from "./src/runtime/map-script/entrypoint.js";
import type { StandardMapConfigEnvelope } from "@swooper/swooper-physics/standard/map-config";
import standardRecipe, {
  projectStandardInitialSetup,
  STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS,
} from "@swooper/swooper-physics/standard";

const runCorrelation = ${JSON.stringify(input.correlation, null, 2)} as const;
// The manifest generator admitted this envelope before building the file plan.
const mapConfig = ${JSON.stringify(config, null, 2)} as unknown as StandardMapConfigEnvelope;

export default createMap({
  ...mapConfig,
  recipe: standardRecipe,
  sourceConfigId: mapConfig.id,
  runCorrelation,
  seed: ${JSON.stringify(input.seed)},
  config: mapConfig.config,
  initialSetup: {
    requestedMapOptions: STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS,
    requestedGameOptions: STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS,
    requestedPlayerOptions: STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS,
    project: projectStandardInitialSetup,
  },
});
`;
}

function renderConfigXml(
  configs: readonly StandardMapConfigEnvelope[],
  options: Readonly<{ moduleId?: string; outputFile?: string; mapRowId?: string }> = {}
): string {
  const moduleId = options.moduleId ?? SWOOPER_MAPS_MOD_DEFINITION.id;
  const rows = configs
    .map(
      (config) => `\t\t<Row
\t\t\tFile="{${moduleId}}/${options.outputFile ?? `maps/${config.id}.js`}"
\t\t\tName="${mapLocalizationTag(options.mapRowId ?? config.id, "name")}"
\t\t\tDescription="${mapLocalizationTag(options.mapRowId ?? config.id, "description")}"
\t\t\tSortIndex="${config.sortIndex}"
\t\t/>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<Database>
\t<Maps>
${rows}
\t</Maps>
</Database>
`;
}

function renderMapText(configs: readonly StandardMapConfigEnvelope[], runMapId?: string): string {
  const rows = configs.flatMap((config) => {
    const id = runMapId ?? config.id;
    return [
      { tag: mapLocalizationTag(id, "name"), text: config.name },
      { tag: mapLocalizationTag(id, "description"), text: config.description },
    ];
  });
  if (!runMapId) {
    for (const { customHazard } of CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS) {
      rows.push({ tag: customHazard.localizationTag, text: customHazard.localizationText });
    }
  }
  return renderEnglishText(rows);
}

function renderModuleText(): string {
  return renderEnglishText([
    { tag: moduleLocalizationTag("name"), text: SWOOPER_MAPS_MOD_DEFINITION.name },
    { tag: moduleLocalizationTag("description"), text: SWOOPER_MAPS_MOD_DEFINITION.description },
  ]);
}

// Biome attrition hazards. Custom, permanent, damaging PlotEffects - the data-defined twin
// of the engine-internal ocean damage. PROVEN LIVE (a stationary unit on a DESERT_HEAT tile
// took exactly 11 HP across one turn): a PlotEffects row with Damage>0 and no TriggerOnEnter
// inflicts that Damage on ANY unit occupying the tile, every turn - the "crossing here is
// dangerous" model. Each is permanent (TimeDecay/UnoccupiedDecay=false) and land-only
// (AllowOnWater=false). They are placed by the ecology plot-effect plan on the most
// physically EXTREME tiles of each biome (highest climate-stress score), not by geometry:
//   - DESERT_HEAT - deepest/hottest/driest desert (sand stress: aridity + heat)
//   - FROSTBITE - deepest/coldest tundra (snow stress: freeze + elevation, temp <= max)
//   - JUNGLE_FEVER - deepest/hottest-wettest rainforest (jungle stress: heat + humidity)
// This fills a real gap: NO base plot effect is both permanent AND damages occupants per
// turn (permanent ones - FLOODED, SNOW_*_PERMANENT - deal 0; STONE_TRAP/DIGSITE are
// permanent but RemoveOnEnter one-shots; the per-turn damagers - IS_BURNING/PLAGUE/FALLOUT -
// all TimeDecay away).
//
// NO WORLD-VISUAL for custom types (the visual name is "VFX_ADDED_TO_MAP_"+PlotEffectType,
// with no asset for ours; even base PLOTEFFECT_SAND has only a one-shot animation, no
// persistent decal). A missing VFX does NOT gate placement, so the damage still applies; the
// hazard is surfaced via the plot TOOLTIP (the Name) + terrain reading. (Frostbite tiles do
// carry permanent snow, which renders via the terrain material, so cold hazards read
// naturally.) A guaranteed overlay would need the art pipeline / a feature - future work.
//
// Gameplay-DB table form: a ROOT <Database> with raw <Row> entries (Types + PlotEffects).
// Loaded via a gameplay-scope UpdateDatabase action in the modinfo. (Contrast the high-level
// <GameEffects xmlns="GameEffects"> <Modifier> form - a DIFFERENT root that rolls back if
// nested in <Database>. No modifier needed here: PlotEffects.Damage is the whole mechanism.)
function renderBiomeHazardData(): string {
  const typeRows = CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS.map(
    ({ engineKey }) => `    <Row Type="${xmlEscape(engineKey)}" Kind="KIND_PLOTEFFECT"/>`
  ).join("\n");
  const plotEffectRows = CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS.map(
    ({ engineKey, customHazard }) =>
      `    <Row PlotEffectType="${xmlEscape(engineKey)}" Name="${xmlEscape(customHazard.localizationTag)}" TimeDecay="${customHazard.timeDecay}" UnoccupiedDecay="${customHazard.unoccupiedDecay}" TimeValue="${customHazard.timeValue}" Damage="${customHazard.damage}" Defense="${customHazard.defense}" AllowOnWater="${customHazard.allowOnWater}"/>`
  ).join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<Database>
  <Types>
${typeRows}
  </Types>
  <PlotEffects>
${plotEffectRows}
  </PlotEffects>
</Database>
`;
}

type Payload = GeneratedFilePlan["files"][number];

/** A Studio run imports the stable mod's shared data instead of registering it twice. */
function assembleMapFiles(input: {
  scripts: readonly Payload[];
  config: Payload;
  mapText: Payload;
  catalog?: { hazards: Payload; moduleText: Payload };
}): GeneratedFilePlan["files"] {
  const { scripts, config, mapText, catalog } = input;
  const mod = SWOOPER_MAPS_MOD_DEFINITION;
  const id = catalog ? mod.id : STUDIO_RUN_MOD_ID;
  const criteria = catalog ? "always" : `always-${id}`;
  const before = [...scripts, config];
  const after = catalog ? [catalog.hazards, mapText, catalog.moduleText] : [mapText];
  const textAction = { kind: "UpdateText", items: [mapText.relativePath] } as const;
  const info: ModInfo = {
    id,
    version: mod.version,
    properties: {
      name: moduleLocalizationTag("name"),
      description: moduleLocalizationTag("description"),
      authors: mod.authors.join(", "),
      package: mod.packageKind,
    },
    dependencies: catalog
      ? mod.dependencies
      : [{ id: mod.id, title: moduleLocalizationTag("name") }],
    criteria: [{ id: criteria, condition: "always" }],
    groups: [
      {
        id: `game-${id}`,
        scope: "game",
        criteria,
        actions: [
          textAction,
          ...(catalog
            ? [{ kind: "UpdateDatabase" as const, items: [catalog.hazards.relativePath] }]
            : []),
          { kind: "ImportFiles", items: scripts.map((file) => file.relativePath) },
        ],
      },
      {
        id: `shell-${id}`,
        scope: "shell",
        criteria,
        actions: [{ kind: "UpdateDatabase", items: [config.relativePath] }, textAction],
      },
    ],
    localizedText: catalog ? [catalog.moduleText.relativePath] : [],
  };
  const payloads = [...before, ...after].map((file) => file.relativePath);
  const manifest = { relativePath: `${id}.modinfo`, content: renderModInfo(info, payloads) };
  return [...before, manifest, ...after];
}

/**
 * Builds the shipped/deployed Swooper mod artifact plan without touching disk.
 * Catalog source membership is supplied by the caller; this renderer only
 * turns validated configs into generated map entrypoints and Civ7 mod files.
 */
export function buildSwooperCatalogModFilePlan(
  options: Readonly<{
    configs: readonly ValidatedMapConfig[];
    mapScripts: readonly BundledSwooperMapScript[];
  }>
): GeneratedFilePlan {
  const mapScriptsByConfigId = new Map<MapConfigId, string>();
  for (const script of options.mapScripts) {
    if (mapScriptsByConfigId.has(script.configId)) {
      throw new Error(`Duplicate bundled map script for config: ${script.configId}`);
    }
    mapScriptsByConfigId.set(script.configId, script.content);
  }

  const configIds = new Set(options.configs.map((config) => config.canonicalConfig.id));
  for (const configId of mapScriptsByConfigId.keys()) {
    if (!configIds.has(configId)) {
      throw new Error(`Bundled map script has no admitted catalog config: ${configId}`);
    }
  }

  const generatedMapFiles = options.configs.map((config) => {
    const configId = config.canonicalConfig.id;
    const content = mapScriptsByConfigId.get(configId);
    if (content === undefined) {
      throw new Error(`Missing bundled map script for config: ${configId}`);
    }
    return {
      relativePath: `maps/${configId}.js`,
      content,
    };
  });
  const configs = options.configs.map((config) => config.canonicalConfig);
  return {
    exclusiveSets: [
      {
        relativeDir: "maps",
        fileExtension: ".js",
      },
      {
        relativeDir: "config",
        fileExtension: ".xml",
      },
      {
        relativeDir: "data",
        fileExtension: ".xml",
      },
      {
        relativeDir: "text/en_us",
        fileExtension: ".xml",
      },
    ],
    files: assembleMapFiles({
      scripts: generatedMapFiles,
      config: { relativePath: "config/config.xml", content: renderConfigXml(configs) },
      mapText: { relativePath: "text/en_us/MapText.xml", content: renderMapText(configs) },
      catalog: {
        hazards: { relativePath: "data/biome-hazards.xml", content: renderBiomeHazardData() },
        moduleText: { relativePath: "text/en_us/ModuleText.xml", content: renderModuleText() },
      },
    }),
  };
}

/**
 * Builds the request-local generated mod tree from a Studio generation
 * manifest. The run mod owns only the generated map row, map script, and
 * request correlation; shared gameplay data stays owned by the durable
 * Swooper mod that this run depends on. The caller supplies the already-bundled
 * map script so compiler input never enters the product files; the replacement
 * set removes any interrupted predecessor source from a retried request root.
 */
export function buildSwooperRunGeneratedModFilePlan(
  input: SwooperRunGeneratedModPlanInput,
  bundledMapScript: string
): GeneratedFilePlan {
  if (canonicalMapConfigDigest(input.config) !== input.correlation.canonicalConfigDigest) {
    throw new Error("Studio run canonical config digest does not match the launch config.");
  }
  const config = input.config;
  return {
    exclusiveSets: [
      {
        relativeDir: ".source/maps",
        fileExtension: ".ts",
      },
    ],
    files: assembleMapFiles({
      scripts: [
        {
          relativePath: STUDIO_RUN_MAP_SCRIPT_PATH,
          content:
            studioRunMapScriptHeader(input.correlation.generationManifestDigest) + bundledMapScript,
        },
      ],
      config: {
        relativePath: "config/config.xml",
        content: renderConfigXml([config], {
          moduleId: STUDIO_RUN_MOD_ID,
          outputFile: STUDIO_RUN_MAP_SCRIPT_PATH,
          mapRowId: STUDIO_RUN_MAP_ROW_ID,
        }),
      },
      mapText: {
        relativePath: "text/en_us/MapText.xml",
        content: renderMapText([config], STUDIO_RUN_MAP_ROW_ID),
      },
    }),
  };
}
