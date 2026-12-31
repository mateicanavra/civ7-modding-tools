import { GameConsole, type GameConsoleProps } from "@civ7/mapgen-studio-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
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

/** Shows the observed turn with a pair of previously requested Civ settings. */
export const LiveReady: Story = {
  args: {
    ...base,
    isWatching: true,
    reportedSeeds: {
      onRead: () => {},
      reading: false,
      unavailable: false,
      pair: {
        mapSeed: 0,
        gameSeed: -42,
        turn: 41,
        observedAt: "2026-12-31T18:00:00.000Z",
        onCopy: () => {},
      },
    },
    liveRuntime: {
      status: "ok",
      turn: 42,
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
