import { grids, type ModelProgram, recipe, step } from "@civ7/mapgen-core/authoring";
import { mapEffect } from "@civ7/mapgen-game";
import { countMetricMask } from "@civ7/mapgen-metrics";
import { anchor, checkAnchor, compression, recovery, sea, tropicalVapor } from "./controls.js";
import { succession } from "./model/ecology.mjs";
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

const crust = step("drift", {
  output: grid("crust", {
    rock: "f32",
    shield: "f32",
    rift: "f32",
    compression: "f32",
    arc: "f32",
  }),
  controls: { sea, anchor },
  run: ({ setup, settings }) =>
    buildCrust(setup, settings.sea, checkAnchor(setup, settings.anchor)),
});
const uplands = step("orogeny", {
  from: [crust],
  controls: { compression },
  output: grid("uplands", { land: "u8", z: "f32" }),
  run: ({ setup, inputs, settings }) => relief(setup, inputs.crust, settings.compression),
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
});
const forestCover = step("canopy", {
  from: [chart, catchments],
  controls: { recovery },
  output: grid("forestCover", { forest: "u8", vigor: "f32" }),
  run: ({ setup, inputs, settings }) =>
    growForest(setup, inputs.chart, inputs.catchments, settings.recovery),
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
