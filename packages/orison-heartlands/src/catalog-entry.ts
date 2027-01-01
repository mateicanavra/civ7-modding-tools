import { type MapConfigEnvelope, snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import type { studioDraftSetup } from "@civ7/mapgen-game/setup";
import { Errors, type XSchema } from "typebox/schema";
import { editor } from "../dist/catalog-data.js";
import selected from "./maps/configs/orison-heartlands.config.json" with { type: "json" };
import { id } from "./settings.js";

export const heartlandsRelease = {
  directory: "packages/orison-heartlands/src/maps/configs",
  memberIds: [selected.id],
  disabledParameters: ["MapSeaLevel"],
} as const;

export type EditorData = Readonly<{
  configSchema: XSchema;
  draft: MapConfigEnvelope;
  draftSetup: typeof studioDraftSetup;
  stages: readonly {
    stageId: string;
    stageLabel: string;
    steps: readonly {
      stepId: string;
      stepLabel: string;
      fullStepId: string;
      settingsPaths: readonly (readonly string[])[];
    }[];
  }[];
}>;

function admitCanonicalConfig(value: unknown): MapConfigEnvelope {
  const envelope = snapshotMapConfigEnvelope(value);
  if (!envelope || envelope.recipe !== id) throw new TypeError("Invalid Heartlands map file");
  if (envelope.latitudeBounds.topLatitude <= envelope.latitudeBounds.bottomLatitude) {
    throw new TypeError("Inverted map latitude");
  }
  const [valid, issues] = Errors(editor.configSchema, envelope.config);
  if (!valid)
    throw new TypeError(issues.map((e) => `/config${e.instancePath}: ${e.message}`).join("\n"));
  return envelope;
}

/** Load settings derived from the authored recipe without loading the simulation. */
export const mapCatalogEntry = {
  id,
  draft: Object.freeze(editor.draftSetup),
  label: "Orison / Heartlands",
  configSchema: editor.configSchema,
  defaultCanonicalConfig: admitCanonicalConfig(editor.draft),
  catalogConfigs: [admitCanonicalConfig(selected)],
  uiMeta: { namespace: id, recipeId: id, stages: editor.stages },
  layerHints: {
    preferredDataTypeKey: "heartlands.sediment",
    comparisonOrder: [
      "heartlands.land",
      "heartlands.channel",
      "heartlands.biome",
      "heartlands.cover",
      "heartlands.forest",
      "heartlands.rain",
      "heartlands.elevation",
    ],
  },
  loadDag: async () => (await import("../dist/dag.js")).heartlandsRecipeDag,
  admitCanonicalConfig,
} as const;
