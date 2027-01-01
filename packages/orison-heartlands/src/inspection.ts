import {
  type InspectionView,
  type Lens,
  legend,
  mix,
  projectInspection,
} from "@civ7/mapgen-cartography";
import type { MapSetup } from "@civ7/mapgen-core";
import { atlas, preview } from "./forecast.js";
import type { World } from "./recipe.js";

type Tile = ReturnType<typeof atlas>["cells"][number];
type Key = readonly [color: string, label: string];

/** Formats a model category for the legend and selected hex. */
const words = (value: string) => value.replaceAll("_", " ").replace(/^./, (a) => a.toUpperCase());

// Orison Fieldbook's scales and palette describe the atlas projection, not native game data.
const provinces: Record<string, Key> = {
  cordillera: ["#a5492d", "Mountain belt"],
  craton: ["#755377", "Shield"],
  marbles: ["#cd7d89", "Folded stone"],
  playa: ["#db9938", "Salt basin"],
  silt: ["#68804a", "Alluvium"],
  range: ["#b7a449", "Pasture"],
  grove: ["#287258", "Grove"],
  banks: ["#39678d", "Banks"],
  lagoon: ["#2b9f9a", "Lagoon"],
};

function gradient(
  name: string,
  note: string,
  field: "ice" | "silt" | "rainModel" | "dry" | "green",
  low: Key,
  high: Key,
  water: string,
  streams = false
): Lens<Tile> {
  return {
    id: field,
    name,
    note,
    options: {
      details: false,
      streams,
      fill: (tile) => (tile.biome === "marine" ? water : mix(low[0], high[0], tile[field] / 255)),
    },
    legend: [low, high, [water, "Water"], ...(streams ? [["#105e80", "Navigable"] as const] : [])],
    read: (tile) =>
      tile.biome === "marine"
        ? "Water"
        : field === "silt"
          ? `Sediment ${tile.silt}/255 · ${tile.runoff} contributing tiles`
          : `${name} index ${tile[field]}/255`,
  };
}

/** Each modeled field supplies its own scale, legend and inspection text. */
const lenses: readonly Lens<Tile>[] = [
  {
    id: "terrain",
    name: "Terrain",
    note: "Modeled landforms, vegetation and river paths.",
    options: {},
    legend,
    read: (tile) => (tile.volcano ? "Volcano" : words(tile.feature || "No feature")),
  },
  {
    id: "crust",
    name: "Crust",
    note: "Relative compression before uplift and erosion.",
    options: {
      details: false,
      streams: false,
      fill: (tile) => (tile.earlyLand ? mix("#dfdabe", "#a53925", tile.stress / 255) : "#86b5c0"),
    },
    legend: [
      ["#dfdabe", "Low stress"],
      ["#a53925", "High stress"],
      ["#86b5c0", "Early sea"],
    ],
    read: (tile) => (tile.earlyLand ? `Compression ${tile.stress}/255` : "Early sea"),
  },
  gradient(
    "Ice",
    "Accumulated scour on surviving land.",
    "ice",
    ["#ece1bd", "Light scour"],
    ["#525083", "Deep scour"],
    "#8ab4bd"
  ),
  gradient(
    "Rivers",
    "Darker earth holds more sediment.",
    "silt",
    ["#eee7cc", "Little"],
    ["#9c4923", "Abundant"],
    "#8ebfcb",
    true
  ),
  gradient(
    "Rain",
    "Relative rainfall across seasons.",
    "rainModel",
    ["#edbc76", "Dry"],
    ["#045851", "Wet"],
    "#9ebec5"
  ),
  gradient(
    "Dry season",
    "Water supply in the driest quarter.",
    "dry",
    ["#e2a865", "Dry"],
    ["#236757", "Wet"],
    "#95b9c9"
  ),
  gradient(
    "Woodland",
    "Woodland potential before game placement.",
    "green",
    ["#ebdb9c", "Sparse"],
    ["#10553e", "Dense"],
    "#9cbfc8",
    true
  ),
  {
    id: "provinces",
    name: "Provinces",
    note: "Strongest of nine overlapping affinities.",
    options: {
      details: false,
      streams: false,
      fill: (tile) =>
        mix(
          tile.biome === "marine" ? "#d2e3df" : "#f8efd7",
          provinces[tile.district]![0],
          Math.min(1, 0.3 + tile.power / 255)
        ),
    },
    legend: Object.values(provinces),
    read: (tile) => `${provinces[tile.district]![1]} · ${tile.power}/255`,
  },
  {
    id: "forecast",
    name: "Forecast",
    note: "Estimated resources and starting sites. The game decides final placements.",
    markerLabel: "Possible starting site",
    options: { markers: true, resources: true },
    legend: [
      ["#9f4026", "Possible start"],
      ["#884621", "Resource"],
      ["#105e80", "Navigable"],
    ],
    read: (tile) =>
      tile.resource ? `Estimated resource · ${words(tile.resource)}` : "No resource forecast",
  },
];

/** Read the completed world once. Estimated resources and starts remain explicitly labeled. */
export function inspectHeartlands(setup: MapSetup, world: World): InspectionView {
  return {
    ...projectInspection(atlas(setup, world, preview(setup, world)), "terrain", lenses),
    selection: { label: "Continental candidate", index: world.crust.candidate },
  };
}
