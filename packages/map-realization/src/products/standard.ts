import { renderEnglishText, escapeXml as xmlEscape } from "@civ7/mod-format";
import { SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import standard from "@swooper/swooper-physics/map";
import { SWOOPER_MAPS_MOD_DEFINITION } from "@swooper/swooper-physics/mod-definition";
import { CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS } from "@swooper/swooper-physics/standard/civ7-plot-effects";
import type { HostDeclaration } from "../declarations.js";

function moduleLocalizationTag(field: "name" | "description"): string {
  const suffix = field === "name" ? "NAME" : "DESCRIPTION";
  return `LOC_MODULE_${SWOOPER_MAPS_MOD_DEFINITION.id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_${suffix}`;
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
type Hazard = Readonly<{
  engineKey: string;
  customHazard: (typeof CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS)[number]["customHazard"];
}>;
function renderBiomeHazardData(hazards: readonly Hazard[]): string {
  const typeRows = hazards
    .map(({ engineKey }) => `    <Row Type="${xmlEscape(engineKey)}" Kind="KIND_PLOTEFFECT"/>`)
    .join("\n");
  const plotEffectRows = hazards
    .map(
      ({ engineKey, customHazard }) =>
        `    <Row PlotEffectType="${xmlEscape(engineKey)}" Name="${xmlEscape(customHazard.localizationTag)}" TimeDecay="${customHazard.timeDecay}" UnoccupiedDecay="${customHazard.unoccupiedDecay}" TimeValue="${customHazard.timeValue}" Damage="${customHazard.damage}" Defense="${customHazard.defense}" AllowOnWater="${customHazard.allowOnWater}"/>`
    )
    .join("\n");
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

function hazardFiles(hazards: readonly Hazard[]) {
  return {
    gameData: [{ relativePath: "data/biome-hazards.xml", content: renderBiomeHazardData(hazards) }],
    extraText: hazards.map(({ customHazard }) => ({
      tag: customHazard.localizationTag,
      text: customHazard.localizationText,
    })),
  };
}

// Installed catalogs insert plain rows. Use separate physical keys in either load order.
function scopedHazards(namespace: string) {
  const hazards = CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS.map(({ engineKey, customHazard }) => {
    const key = engineKey.replace(/^PLOTEFFECT_/, `PLOTEFFECT_${namespace}_`);
    return {
      original: engineKey,
      engineKey: key,
      customHazard: { ...customHazard, localizationTag: `LOC_${key}_NAME` },
    };
  });
  const plotEffectAliases = Object.freeze(
    Object.fromEntries(hazards.map(({ original, engineKey }) => [original, engineKey]))
  );
  return { ...hazardFiles(hazards), bindings: { plotEffectAliases } };
}

const { bindings: controllerBindings, ...controllerHazardFiles } = scopedHazards("CIV7_CONTROLLER");

export { controllerHazardFiles };

const mod = SWOOPER_MAPS_MOD_DEFINITION;
export const layout = {
  configPath: "config/config.xml",
  textPath: "text/en_us/MapText.xml",
  gameFirst: true,
} as const;
export const standardHost: HostDeclaration = {
  definition: standard,
  draftBindings: controllerBindings,
  pack: scopedHazards,
  directory: "packages/swooper-physics/src/maps/configs",
  memberIds: standardMapConfigs.map(({ id }) => id),
  installId: SWOOPER_PHYSICS_MOD_ID,
  program: {
    definition: "@swooper/swooper-physics/map",
    input: "@swooper/swooper-physics/standard",
    emittedSuffix: "/dist/recipes/standard.js",
    inputDigest: "standardSha256",
    programDigest: "programSha256",
    logPrefix: "[SWOOPER_MOD]",
  },
  module: {
    id: mod.id,
    version: mod.version,
    properties: {
      name: moduleLocalizationTag("name"),
      description: moduleLocalizationTag("description"),
      authors: mod.authors.join(", "),
      package: mod.packageKind,
    },
    dependencies: mod.dependencies,
  },
  contributions: {
    ...layout,
    criteriaId: "always",
    exclusiveSets: [
      { relativeDir: "maps", fileExtension: ".js" },
      { relativeDir: "config", fileExtension: ".xml" },
      { relativeDir: "data", fileExtension: ".xml" },
      { relativeDir: "text/en_us", fileExtension: ".xml" },
    ],
    ...hazardFiles(CUSTOM_PLOT_EFFECT_HAZARD_PROJECTIONS),
    moduleText: { relativePath: "text/en_us/ModuleText.xml", content: renderModuleText() },
  },
};
