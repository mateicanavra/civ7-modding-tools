import type { Meta, StoryObj } from "@storybook/react-vite";
import { PipelineStage, type PipelineStageProps } from "@swooper/mapgen-studio-ui";
import type { ReactNode } from "react";
import { recipeDagFixture } from "../../../storybook/recipeDagFixture.js";

/**
 * Adapted from `.design-sync/previews/PipelineStage.tsx`. The recipe dependency
 * graph as a first-class stage view: a headless-laid-out SVG canvas — dependency
 * rank crossed with derived domain lanes, bundled artifact edges, and selectable stage
 * nodes that expand to their steps. Driven by the shared `recipeDagFixture`
 * (just the fields rendered here) so `buildRecipeDagLayout` lays it out
 * deterministically with no server.
 */
const meta = {
  title: "panels/PipelineStage",
  component: PipelineStage,
} satisfies Meta<typeof PipelineStage>;

export default meta;
type Story = StoryObj<typeof meta>;

const noop = () => {};

// The full prop bag — used both as `args` (to satisfy the typed `StoryObj`'s
// required props) and spread into the rendered component.
const props = {
  recipeId: "mod-swooper-maps/standard",
  dag: recipeDagFixture,
  status: "ready",
  error: null,
  expandedStageIds: new Set(["relief"]),
  selectedStageId: null,
  onToggleStage: noop,
  onSelectStage: noop,
  topInset: 16,
  bottomInset: 16,
} satisfies PipelineStageProps;

// Preview-only relative dark Stage surface — the component is `absolute inset-0`,
// so it needs a bounded positioned host; a wide viewport reveals the lanes/nodes/
// edges. Not a DS export.
function Stage({ children }: { children: ReactNode }) {
  return (
    <div
      className="relative bg-background"
      style={{ width: 1080, height: 600, borderRadius: 8, overflow: "hidden" }}
    >
      {children}
    </div>
  );
}

/**
 * Renders the ready graph with domain lanes, dependency ranks, and the fixture's `relief` stage
 * expanded, keeping the story's expanded-stage identifier coupled to the shared DAG fixture.
 */
export const PipelineGraph: Story = {
  args: props,
  render: (args) => (
    <Stage>
      <PipelineStage {...args} />
    </Stage>
  ),
};
