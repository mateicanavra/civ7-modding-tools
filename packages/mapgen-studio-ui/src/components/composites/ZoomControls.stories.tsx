import { ZoomControls } from "@civ7/mapgen-studio-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";

/** Registers the map camera controls in the composite workbench. */
const meta = {
  title: "composites/ZoomControls",
  component: ZoomControls,
} satisfies Meta<typeof ZoomControls>;

export default meta;

const noop = () => {};
/** Shows the controls without connecting a live map camera. */
export const Default: StoryObj<typeof meta> = {
  args: { onZoomOut: noop, onFitView: noop, onZoomIn: noop },
};
