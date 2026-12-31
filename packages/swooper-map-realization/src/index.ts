import { assessCiv7SignedIntSeed } from "@civ7/map-policy/setup";
import {
  type ModInfo,
  renderEnglishText,
  renderModInfo,
  escapeXml as xmlEscape,
} from "@civ7/mod-format";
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
import { SWOOPER_MAPS_MOD_DEFINITION } from "@swooper/swooper-physics/mod-definition";
import { STANDARD_RECIPE_ID } from "@swooper/swooper-physics/standard";
import { CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS } from "@swooper/swooper-physics/standard/civ7-plot-effects";
import {
  admitStandardMapConfig,
  canonicalMapConfigContentDigest,
  canonicalMapConfigDigest,
  type StandardMapConfigEnvelope,
  type ValidatedMapConfig,
  validateCanonicalMapConfig,
} from "@swooper/swooper-physics/standard/map-config";
import type { SwooperMapInput } from "./map-script/input.js";

// Bound by the package build in the emitted module. No runtime file or compiler access.
declare const __swooperMapProgram: string;

function renderMapScript(input: SwooperMapInput): string {
  // Keep authored text in a single JSON literal, including Unicode line separators.
  const literal = JSON.stringify(canonicalSortedJson(input))
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
  return `const __swooperMapInput = JSON.parse(${literal});\n${__swooperMapProgram}`;
}

type MapRegistration = Pick<StandardMapConfigEnvelope, "name" | "description" | "sortIndex"> & {
  tag: string;
  script: Payload;
};

// Outside LOC_MAP_* so even a custom catalog id of "map-studio-run" cannot share these rows.
const studioMap = {
  name: "Swooper Studio Map",
  description: "Play the latest map sent from Studio. Starts with Swooper Earthlike.",
  sortIndex: 504,
  tag: "LOC_SWOOPER_STUDIO_MAP",
} as const;

function moduleLocalizationTag(field: "name" | "description"): string {
  const suffix = field === "name" ? "NAME" : "DESCRIPTION";
  return `LOC_MODULE_${SWOOPER_MAPS_MOD_DEFINITION.id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_${suffix}`;
}

function renderConfigXml(moduleId: string, maps: readonly MapRegistration[]): string {
  const rows = maps
    .map(
      ({ script, tag, sortIndex }) => `\t\t<Row
\t\t\tFile="{${moduleId}}/${script.relativePath}"
\t\t\tName="${tag}_NAME"
\t\t\tDescription="${tag}_DESCRIPTION"
\t\t\tSortIndex="${sortIndex}"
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

function renderMapText(maps: readonly MapRegistration[], catalog: boolean): string {
  const rows = maps.flatMap(({ tag, name, description }) => [
    { tag: `${tag}_NAME`, text: name },
    { tag: `${tag}_DESCRIPTION`, text: description },
  ]);
  if (catalog) {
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

/** Only the catalog registers shared hazards and module text. */
function assembleMapFiles(
  maps: readonly MapRegistration[],
  catalog?: { hazards: Payload; moduleText: Payload }
): GeneratedFilePlan["files"] {
  const mod = SWOOPER_MAPS_MOD_DEFINITION;
  const id = catalog ? mod.id : STUDIO_RUN_MOD_ID;
  const criteria = catalog ? "always" : `always-${id}`;
  const scripts = maps.map(({ script }) => script);
  const config = { relativePath: "config/config.xml", content: renderConfigXml(id, maps) };
  const mapText = {
    relativePath: "text/en_us/MapText.xml",
    content: renderMapText(maps, !!catalog),
  };
  const before = [...scripts, config];
  const after = catalog ? [catalog.hazards, mapText, catalog.moduleText] : [mapText];
  const textAction = { kind: "UpdateText", items: [mapText.relativePath] } as const;
  const info: ModInfo = {
    id,
    version: mod.version,
    properties: {
      name: catalog ? moduleLocalizationTag("name") : studioMap.name,
      description: catalog ? moduleLocalizationTag("description") : studioMap.description,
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

function renderCatalogScript(config: StandardMapConfigEnvelope): string {
  return renderMapScript({
    kind: "catalog",
    config,
    configHash: canonicalMapConfigContentDigest(config),
    envelopeHash: canonicalMapConfigDigest(config),
  });
}

/** Render the selected catalog with native map seed and stable configuration evidence. */
export function buildSwooperCatalogModFilePlan(
  options: Readonly<{ configs: readonly ValidatedMapConfig[] }>
): GeneratedFilePlan {
  const ids = new Set<string>();
  const maps = options.configs.map(({ fileName, canonicalConfig }) => {
    const { canonicalConfig: config } = validateCanonicalMapConfig({
      fileName,
      raw: canonicalConfig,
    });
    if (ids.has(config.id)) throw new Error(`Duplicate catalog map: ${config.id}`);
    ids.add(config.id);
    return {
      name: config.name,
      description: config.description,
      sortIndex: config.sortIndex,
      tag: `LOC_MAP_${config.id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
      script: { relativePath: `maps/${config.id}.js`, content: renderCatalogScript(config) },
    };
  });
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
    files: assembleMapFiles(maps, {
      hazards: { relativePath: "data/biome-hazards.xml", content: renderBiomeHazardData() },
      moduleText: { relativePath: "text/en_us/ModuleText.xml", content: renderModuleText() },
    }),
  };
}

function studioMapPlan(content: string): GeneratedFilePlan {
  return {
    exclusiveSets: [{ relativeDir: ".source/maps", fileExtension: ".ts" }],
    files: assembleMapFiles([
      { ...studioMap, script: { relativePath: STUDIO_RUN_MAP_SCRIPT_PATH, content } },
    ]),
  };
}

/** Start the optional companion with shipped Earthlike, native seed and no Run evidence. */
export function buildSwooperStudioMapModFilePlan(): GeneratedFilePlan {
  const earthlike = standardMapConfigs.find(({ id }) => id === "swooper-earthlike");
  if (!earthlike) throw new Error("The shipped Swooper catalog is missing Earthlike.");
  return studioMapPlan(renderCatalogScript(admitStandardMapConfig(earthlike)));
}

/** Authenticate the request and reapply Standard admission before rendering its four files. */
export function buildSwooperRunGeneratedModFilePlan(
  manifest: StudioRunGenerationManifest
): GeneratedFilePlan {
  const verified = parseStudioRunGenerationManifest(manifest);
  const { canonicalConfig, seed } = verified.payload.launchEnvelope;
  if (canonicalConfig.recipe !== STANDARD_RECIPE_ID) {
    throw new Error(
      `Swooper run manifest recipe envelope must be ${STANDARD_RECIPE_ID}; got ${canonicalConfig.recipe}.`
    );
  }
  const config = admitStandardMapConfig(canonicalConfig);
  const runCorrelation = runCorrelationForManifest(verified);
  if (canonicalMapConfigDigest(config) !== runCorrelation.canonicalConfigDigest) {
    throw new Error("Studio run canonical config digest does not match the launch config.");
  }
  return studioMapPlan(
    studioRunMapScriptHeader(runCorrelation.generationManifestDigest) +
      renderMapScript({ kind: "run", config, seed: numericLaunchSeed(seed), runCorrelation })
  );
}

function numericLaunchSeed(seed: number): number {
  if (!assessCiv7SignedIntSeed(seed).ok) {
    throw new Error("Swooper run manifest seed must be a supported integer.");
  }
  return seed;
}
