import type { Meta, StoryObj } from "@storybook/react-vite";
import { GameConsole, type GameConsoleProps } from "@swooper/mapgen-studio-ui";
import type { ReactNode } from "react";

/**
 * Adapted from `.design-sync/previews/GameConsole.tsx`. The live-Civ7 command
 * cluster (live status chip + autoplay / live connection / Run in Game history) as
 * composed into the header's Game bar. Tooltips come from the global decorator's
 * `TooltipProvider`.
 */
const meta = {
  title: "panels/GameConsole",
  component: GameConsole,
} satisfies Meta<typeof GameConsole>;

export default meta;
type Story = StoryObj<typeof meta>;

const noop = () => {};

const base = {
  onToggleAutoplay: noop,
  onToggleLive: noop,
  operationControlsDisabled: false,
  isRunInGameRunning: false,
  runInGameStatus: null,
  runInGameCurrentRelation: "current",
  onCopyRunInGameDiagnostics: noop,
  saveDeployStatus: null,
} satisfies Omit<GameConsoleProps, "liveRuntime">;

// Preview-only centered dark bar so the floating cluster reads on its real
// substrate — not a DS export.
function Bar({ children }: { children: ReactNode }) {
  return (
    <div
      className="relative bg-background"
      style={{ padding: 16, borderRadius: 8, display: "flex", justifyContent: "center" }}
    >
      {children}
    </div>
  );
}

/** Shows live Civ7 readiness and provenance alongside the enabled game command cluster. */
export const LiveReady: Story = {
  args: {
    ...base,
    isWatching: true,
    // `seed` is numeric on GameConsoleLiveRuntime (the preview's string was a
    // loose mock); corrected to the real type here.
    liveRuntime: {
      status: "ok",
      turn: 42,
      seed: 1474829,
      readiness: "Civ7 ready",
      autoplayActive: false,
    },
  },
  render: (args) => (
    <Bar>
      <GameConsole {...args} />
    </Bar>
  ),
};

/** A live game and a successful Save leave the earlier launch unresolved. */
export const UncertainRun: Story = {
  args: {
    ...base,
    isWatching: true,
    liveRuntime: { status: "ok", turn: 42, autoplayActive: false },
    runInGameCurrentRelation: "stale",
    runInGameStatus: {
      phase: "uncertain",
      requestId: "run-sent",
      diagnosticsId: "details-sent",
      safeFailureCategory: "attribution",
      canRetry: false,
    },
    saveDeployStatus: { phase: "complete", requestId: "save-new", active: false },
  },
  render: (args) => (
    <Bar>
      <GameConsole {...args} />
    </Bar>
  ),
};

/** Exercises the command cluster's unavailable state before a live Civ7 runtime is observed. */
export const NoLiveGame: Story = {
  args: { ...base, liveRuntime: undefined },
  render: (args) => (
    <Bar>
      <GameConsole {...args} />
    </Bar>
  ),
};
