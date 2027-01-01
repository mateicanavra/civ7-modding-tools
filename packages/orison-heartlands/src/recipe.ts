import {
  defineArtifact,
  grids,
  type ModelProgram,
  recipe,
  step,
  Type,
  TypedArraySchemas,
  type VizGridProjection,
} from "@civ7/mapgen-core/authoring";
import { mapEffect } from "@civ7/mapgen-game";
import { countMetricMask } from "@civ7/mapgen-metrics";
import {
  anchor,
  candidateIndex,
  compression,
  recovery,
  resolveAnchor,
  sea,
  tropicalVapor,
} from "./controls.js";
import { features, succession } from "./model/ecology.mjs";
import { evolveLandscape } from "./model/history.mjs";
import { channels } from "./model/hydrology.mjs";
import { landscape } from "./model/landscape.mjs";
import { buildCrust } from "./model/plates.mjs";
import { provenance } from "./model/provenance.mjs";
import { growForest } from "./model/rainforest.mjs";
import { relief } from "./model/uplift.mjs";
import monsoon from "./presets/monsoon.json" with { type: "json" };
import { projectHeartlands } from "./proposal.js";
import { id } from "./settings.js";

export { pin } from "./controls.js";
export { latitudeBounds } from "./settings.js";
export { surface } from "./surface.js";

const grid = grids(id);

/** These are the raw fields used by the model, not the atlas color or forecast indices. */
function layer(
  dims: VizGridProjection["dims"],
  key: string,
  label: string,
  field: VizGridProjection["field"]
): VizGridProjection {
  return {
    kind: "grid",
    spaceId: "tile.hexOddR",
    dataTypeKey: `heartlands.${key}`,
    dims,
    meta: { label },
    field,
  };
}

// A biome code is a name, not a magnitude. Carry that distinction through every viewer.
function categories(
  dims: VizGridProjection["dims"],
  key: string,
  label: string,
  values: Extract<VizGridProjection["field"], { format: "u8" }>["values"],
  labels: readonly string[],
  colors: readonly number[]
): VizGridProjection {
  const entry = (name: string, value: number) => {
    const color = colors[value];
    if (color === undefined) throw Error(`No color for ${key}:${value}`);
    return {
      value,
      label: name,
      color: [color >> 16, (color >> 8) & 255, color & 255, 255] as const,
    };
  };
  return {
    ...layer(dims, key, label, {
      format: "u8",
      values,
      valueSpec: { scale: "categorical", domain: { kind: "fromStats" } },
    }),
    meta: {
      label,
      palette: { kind: "categorical" },
      categories: [entry(labels[0], 0), ...labels.slice(1).map((name, i) => entry(name, i + 1))],
    },
  };
}

const coast = ["Water", "Land"];
const coastColors = [0x368ca9, 0xe1c584];
const coverNames = features.map((name) =>
  name ? name.replaceAll("_", " ").toLowerCase() : "No cover"
);
const crustField = TypedArraySchemas.f32({ cardinality: "map-grid" });
const crust = step("drift", {
  output: defineArtifact({
    name: "crust",
    id: `artifact:${id}.crust`,
    schema: Type.Object(
      {
        candidate: candidateIndex,
        rock: crustField,
        shield: crustField,
        rift: crustField,
        compression: crustField,
        arc: crustField,
      },
      { additionalProperties: false }
    ),
  }),
  controls: { sea, anchor },
  run: ({ setup, settings }) =>
    buildCrust(setup, settings.sea, resolveAnchor(setup, settings.anchor)),
  viz: ({ dimensions, observation }) => [
    layer(dimensions, "shield", "Continental shield", {
      format: "f32",
      values: observation.shield,
    }),
    layer(dimensions, "rock", "Crust height", { format: "f32", values: observation.rock }),
  ],
});
const uplands = step("orogeny", {
  from: [crust],
  controls: { compression },
  output: grid("uplands", { land: "u8", z: "f32" }),
  run: ({ setup, inputs, settings }) => relief(setup, inputs.crust, settings.compression),
  viz: ({ dimensions, observation }) => [
    categories(
      dimensions,
      "earlyLand",
      "Land before erosion",
      observation.land,
      coast,
      coastColors
    ),
  ],
});
const catchments = step("ice-ages", {
  from: [crust, uplands],
  controls: { compression, tropicalVapor },
  output: grid("catchments", {
    land: "u8",
    anomaly: "f32",
    sediment: "f32",
    scour: "f32",
    z: "f32",
    parent: "i32",
    flow: "f32",
    wet: "f32",
    driest: "f32",
    bars: "f32",
    channelBelt: "f32",
    warmth: "f32",
  }),
  run: ({ setup, inputs, settings }) =>
    evolveLandscape(setup, inputs.crust, inputs.uplands, settings),
  metrics: ({ observation }) => ({ land: countMetricMask(observation.land) }),
  viz: ({ observation, dimensions }) => [
    categories(dimensions, "land", "Land and water", observation.land, coast, coastColors),
    layer(dimensions, "elevation", "Elevation", { format: "f32", values: observation.z }),
    {
      kind: "grid",
      spaceId: "tile.hexOddR",
      dataTypeKey: "heartlands.sediment",
      dims: dimensions,
      meta: {
        label: "Sediment",
        palette: {
          kind: "continuous",
          stops: [
            [238, 231, 204, 255],
            [156, 73, 35, 255],
          ],
        },
      },
      field: {
        format: "f32",
        values: observation.sediment,
        // Match the atlas silt intensity, log1p(sediment) / 4, including zero.
        valueSpec: { scale: "symlog", domain: { kind: "explicit", min: 0, max: Math.expm1(4) } },
      },
    },
  ],
});
const chart = step("ecotones", {
  from: [crust, catchments],
  output: grid("chart", {
    terrain: "u8",
    magmatic: "u8",
    metamorphic: "u8",
    sediments: "u8",
    basin: "u8",
    biome: "u8",
    region: "u8",
    height: "u16",
    rain: "u8",
  }),
  run: ({ setup, inputs }) => landscape(setup, inputs.crust, inputs.catchments),
  viz: ({ dimensions, observation }) => [
    layer(dimensions, "rain", "Rainfall", { format: "u8", values: observation.rain }),
    categories(
      dimensions,
      "biome",
      "Biome",
      observation.biome,
      ["Marine", "Grassland", "Plains", "Tropical", "Desert", "Tundra"],
      [0x427f99, 0xb1c87e, 0xcebf78, 0x82b16a, 0xe6bc7a, 0xa7bbb1]
    ),
  ],
});
const rivers = step("channels", {
  from: [chart, catchments],
  output: grid("rivers", {
    channel: "u8",
    receiver: "i32",
    discharge: "f32",
    contributing: "u32",
    dryFlow: "f32",
  }),
  run: ({ setup, inputs }) => channels(setup, inputs.chart, inputs.catchments),
  viz: ({ dimensions, observation }) => [
    categories(
      dimensions,
      "channel",
      "River channels",
      observation.channel,
      ["No river", "Minor river", "Navigable river"],
      [0xeee1c7, 0x52b2ac, 0x105e80]
    ),
  ],
});
const forestCover = step("canopy", {
  from: [chart, catchments],
  controls: { recovery },
  output: grid("forestCover", { forest: "u8", vigor: "f32" }),
  run: ({ setup, inputs, settings }) =>
    growForest(setup, inputs.chart, inputs.catchments, settings.recovery),
  viz: ({ dimensions, observation }) => [
    categories(
      dimensions,
      "forest",
      "Rainforest",
      observation.forest,
      ["Absent", "Rainforest"],
      [0xe4d6aa, 0x287258]
    ),
    layer(dimensions, "vigor", "Growth potential", { format: "f32", values: observation.vigor }),
  ],
});
const plants = step("succession", {
  from: [chart, catchments, rivers, forestCover],
  controls: { recovery },
  output: grid("plants", {
    cover: "u8",
    woodland: "u8",
    pasture: "u8",
    garden: "u8",
    reef: "u8",
    upwelling: "u8",
    waterTable: "f32",
  }),
  run: ({ setup, inputs: { chart, catchments, rivers, forestCover }, settings }) =>
    succession(setup, chart, catchments, rivers, forestCover, settings.recovery),
  viz: ({ dimensions, observation }) => [
    categories(
      dimensions,
      "cover",
      "Vegetation cover",
      observation.cover,
      coverNames,
      [
        0xe7dfc4, 0x46885b, 0x9ba855, 0x126357, 0xc29759, 0x417270, 0x69a898, 0x5592bd, 0x1c8f90,
        0x5bbb63, 0x888993, 0xdb8869, 0xb58abb, 0x2ca7a6, 0xe78aa5,
      ]
    ),
  ],
});
const districts = step("provenance", {
  from: [crust, catchments, chart, rivers, plants],
  output: grid("districts", {
    cordillera: "u8",
    craton: "u8",
    marbles: "u8",
    playa: "u8",
    silt: "u8",
    range: "u8",
    grove: "u8",
    banks: "u8",
    lagoon: "u8",
    placer: "u8",
    exposure: "u8",
  }),
  run: ({ setup, inputs: { crust, catchments, chart, rivers, plants } }) =>
    provenance(setup, crust, catchments, chart, rivers, plants),
  viz: ({ dimensions, observation }) => [
    layer(dimensions, "grove", "Grove potential", { format: "u8", values: observation.grove }),
  ],
});

const stages = {
  lithosphere: [crust, uplands],
  watersheds: [catchments, chart, rivers],
  biosphere: [forestCover, plants],
  heartlands: [districts],
} as const;

export type World = ReturnType<ModelProgram<typeof stages>["run"]>;

/** The same eight producers feed a final declared effect on every host. */
export const heartlands = recipe(id, stages, { effect: mapEffect(projectHeartlands) });

/** Each preset reranks the crust on a new map seed. */
export const presets = {
  original: heartlands.defaults,
  highlands: heartlands.resolve({ compression: 1.36 }),
  monsoon: heartlands.admit(monsoon),
  inlandSeas: heartlands.resolve({ sea: 0.6 }),
};
