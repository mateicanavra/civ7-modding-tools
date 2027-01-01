import type { MapCatalogEntry } from "@civ7/mapgen-catalog/factory";
import { recipe, step } from "@civ7/mapgen-core/authoring";
import { map } from "@civ7/mapgen-game";
import {
  fields,
  metadata,
  propose,
  rainLayer,
  ridge,
  windOrigin,
  windRain,
} from "./windward-fields.js";

const rain = step("rain-shadow", {
  from: [ridge],
  controls: { wind: windOrigin },
  output: fields.rain,
  run: ({ inputs, settings, setup }) => ({
    water: windRain(inputs.ridge.height, setup.dimensions.width, settings.wind),
  }),
  viz: rainLayer,
});

export const windward = recipe(metadata.id, { atmosphere: [ridge, rain] }, { effect: propose });
const definition = map({ ...metadata, recipe: windward });

export default definition;

const original = definition.preset();
const east = definition.preset(
  { id: "windward-east", name: "Windward East", sortIndex: 515 },
  { wind: "east" }
);
const graph = windward.graph();

/** Use this entry in a test catalog only. No shipped catalog imports the fixture. */
export const mapCatalogEntry = {
  id: windward.id,
  label: original.name,
  configSchema: windward.schema,
  defaultCanonicalConfig: original,
  catalogConfigs: [original, east],
  uiMeta: {
    namespace: windward.id,
    recipeId: windward.id,
    stages: graph.stages.map(({ stageId, steps }) => ({
      stageId,
      stageLabel: stageId,
      steps: steps.map(({ stepId, fullStepId }) => ({
        stepId,
        fullStepId,
        stepLabel: stepId,
        settingsPaths: windward.settingsPaths(fullStepId),
      })),
    })),
  },
  loadDag: async () => graph,
  admitCanonicalConfig: (input) => definition.select(input).envelope,
  load: async () => definition,
} satisfies MapCatalogEntry;
