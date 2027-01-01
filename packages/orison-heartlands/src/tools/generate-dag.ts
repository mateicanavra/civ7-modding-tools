import { studioDraftSetup } from "@civ7/mapgen-game/setup";
import { applyGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import type { EditorData } from "../catalog-entry.js";
import { portableAnchor } from "../controls.js";
import definition from "../map.js";
import { heartlands } from "../recipe.js";

const dag = heartlands.graph();
const editor = {
  draftSetup: studioDraftSetup,
  configSchema: {
    ...heartlands.schema,
    // A portable preset must be valid on the next seed. The other union member
    // belongs only to a study bound to one grid and seed.
    properties: {
      ...heartlands.schema.properties,
      anchor: {
        ...portableAnchor,
        "x-hold": { source: "sea", property: "referenceSea" },
      },
    },
  },
  draft: definition.preset({
    id: "heartlands-current",
    name: "Orison Heartlands",
    description: "Orison Heartlands preview.",
    sortIndex: 9999,
  }),
  stages: dag.stages.map(({ stageId, steps }) => ({
    stageId,
    stageLabel: stageId,
    steps: steps.map(({ stepId, fullStepId }) => ({
      stepId,
      fullStepId,
      stepLabel: stepId,
      settingsPaths: heartlands.settingsPaths(fullStepId),
    })),
  })),
} satisfies EditorData;

// Keep the Studio pipeline available before generation without loading model code in the editor.
await applyGeneratedFilePlan(
  {
    exclusiveSets: [],
    files: [
      {
        relativePath: "dist/catalog-data.js",
        content: `export const editor = ${JSON.stringify(editor)};\n`,
      },
      {
        relativePath: "dist/catalog-data.d.ts",
        content: 'export declare const editor: import("../src/catalog-entry.js").EditorData;\n',
      },
      {
        relativePath: "dist/dag.js",
        content: `export const heartlandsRecipeDag = ${JSON.stringify(dag)};\n`,
      },
      {
        relativePath: "dist/dag.d.ts",
        content: [
          'import type { RecipeDag } from "@civ7/mapgen-core/authoring/recipe-dag";',
          "export declare const heartlandsRecipeDag: RecipeDag;",
          "",
        ].join("\n"),
      },
    ],
  },
  { outputRoot: "." }
);
