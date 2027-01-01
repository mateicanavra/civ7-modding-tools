import {
  type PipelineConfig,
  RecipePanel,
  type RecipePanelProps,
  type SelectOption,
} from "@civ7/mapgen-studio-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";

/**
 * Adapted from `.design-sync/previews/RecipePanel.tsx`. The 340px Recipe dock:
 * recipe/config selection + a schema-driven config editor. A small but
 * real RJSF schema + matching config drive the editor. Tooltips come from
 * the global decorator's `TooltipProvider`.
 */
const meta = {
  title: "panels/RecipePanel",
  component: RecipePanel,
} satisfies Meta<typeof RecipePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

const noop = () => {};

const recipeOptions: SelectOption[] = [{ value: "standard", label: "Standard" }];

// A small but real RJSF schema + matching config so the editor renders.
const configSchema = {
  type: "object",
  properties: {
    elevation: {
      type: "object",
      title: "Elevation",
      properties: {
        seaLevel: { type: "number", title: "Sea level", default: 0.6 },
        mountainDensity: { type: "number", title: "Mountain density", default: 0.3 },
      },
    },
    climate: {
      type: "object",
      title: "Climate",
      properties: {
        rainfall: {
          type: "string",
          title: "Rainfall",
          enum: ["arid", "temperate", "wet"],
          default: "temperate",
        },
      },
    },
  },
};
const config: PipelineConfig = {
  elevation: { seaLevel: 0.6, mountainDensity: 0.3 },
  climate: { rainfall: "temperate" },
};

const base = {
  config,
  configSchema,
  onConfigChange: noop,
  recipeOptions,
  mapPicker: {
    draft: { id: "studio-current", name: "Studio Current" },
    dialog: null,
    onOpenChange: noop,
  },
  recipeId: "standard",
  onRecipeChange: noop,
  onSaveToCurrent: noop,
  onSaveAsNew: noop,
  onImportConfig: noop,
  onExportConfig: noop,
  isSaveDeployRunning: false,
  saveDeployStatus: null,
  isSaveDisabled: false,
  isDirty: false,
} satisfies Omit<RecipePanelProps, "recipeCollapsed" | "configCollapsed">;

// Preview-only bounded dark dock so the floating panel reads on its real
// substrate — not a DS export.
function Dock({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background" style={{ padding: 16, height: 540, display: "flex" }}>
      {children}
    </div>
  );
}

/** Shows the full authoring dock with both recipe selection and schema config controls expanded. */
export const RecipeAndConfig: Story = {
  args: { ...base, recipeCollapsed: false, configCollapsed: false },
  render: (args) => (
    <Dock>
      <RecipePanel {...args} />
    </Dock>
  ),
};

/** Shared controls have no per-stage focus toggle. */
export const FlatControls: Story = {
  ...RecipeAndConfig,
  args: {
    ...base,
    recipeCollapsed: false,
    configCollapsed: false,
    onSaveAsNew: undefined,
    onSaveToCurrent: undefined,
    configSchema: {
      type: "object",
      properties: { sea: { type: "number", title: "Sea datum", default: 0.38 } },
    },
    config: { sea: 0.38 },
    previewImpact: {
      mapSeed: -315697329,
      gameSeed: 123,
      tiles: 5760,
      generation: 2,
      selection: { label: "Continental candidate", index: 2 },
      controls: [
        {
          label: "Sea datum",
          value: "0.38",
          readers: ["drift"],
          reach: [
            { step: "drift", outputs: ["crust"] },
            { step: "orogeny", outputs: ["uplands"] },
          ],
        },
      ],
      comparison: {
        generation: 1,
        selection: { label: "Continental candidate", index: 0 },
        edits: [{ path: "Sea datum", before: "0.6", after: "0.38" }],
        inputs: [
          {
            step: "drift",
            edits: [{ path: "sea", before: "0.6", after: "0.38" }],
            resolved: JSON.stringify({ sea: 0.38, anchor: "auto" }, null, 2),
          },
        ],
        reach: [{ step: "drift", outputs: ["crust"] }],
        fields: [{ id: "land", label: "Land and water", changed: 2059 }],
      },
    },
  },
};

/** The saved project can differ from the draft and from installed files. */
export const InstallationCheck: Story = {
  ...RecipeAndConfig,
  args: {
    ...base,
    recipeCollapsed: false,
    configCollapsed: false,
    installationCheck: {
      ...base.mapPicker.draft,
      pending: false,
      message: "The installed files differed from the catalog. Checked Dec 29, 2026, 10:30:00 PM.",
      onCheck: noop,
    },
  },
};

/** A receipt belongs to the submitted map, not the restored editor. */
export const PreviousSave: Story = {
  ...RecipeAndConfig,
  args: {
    ...base,
    recipeCollapsed: false,
    configCollapsed: false,
    saveReview: {
      target: { name: "River Trial", id: "river-trial" },
      requestId: "studio-save-deploy-0c2c9b23-f6eb-4468-8baa-06857b7cfc19",
      message: "Saved and deployed.",
      onKeepDraft: noop,
    },
  },
};

/** Isolates recipe selection while the config disclosure is collapsed. */
export const RecipeSelection: Story = {
  args: { ...base, recipeCollapsed: false, configCollapsed: true },
  render: (args) => (
    <Dock>
      <RecipePanel {...args} />
    </Dock>
  ),
};
