import { GameConsole, type GameConsoleProps } from "@civ7/mapgen-studio-ui";
import {
  describeRunHost,
  type RunInGameOperationStatus,
  settledHostUnknown,
} from "../features/runInGame/status";
import { type RunLaunchArgs, useRunInGameLaunch } from "./hooks/useRunInGameLaunch";
import type { StudioGameBarProps } from "./StudioShell";

type Review = NonNullable<GameConsoleProps["draftReview"]>;

function describeInputs({
  seed,
  gameSeed,
  worldSettings,
}: {
  seed: string | number;
  gameSeed: string | number;
  worldSettings: { mapSize: string; playerCount?: number };
}) {
  return `Map seed ${seed} · Game seed ${gameSeed} · ${worldSettings.mapSize.replace("MAPSIZE_", "")} · ${worldSettings.playerCount ?? "Unknown"} players`;
}

function draftProblem({ canonicalConfig, setupConfig, worldSettings }: RunLaunchArgs) {
  if (
    canonicalConfig.recipe !== "standard" ||
    worldSettings.mapSize !== "MAPSIZE_STANDARD" ||
    worldSettings.playerCount !== 6
  )
    return "Choose Standard with six players.";
  if (worldSettings.resources !== "balanced" && worldSettings.resources !== "strategic")
    return "This draft has an unsupported resource setting.";
  if (
    setupConfig.savedConfig ||
    setupConfig.mapScript ||
    Object.keys(setupConfig.gameOptions).length ||
    Object.keys(setupConfig.mapOptions).length ||
    setupConfig.playerOptions.some(
      ({ playerId, options }) => playerId < 0 || playerId >= 6 || Object.keys(options).length
    )
  )
    return "Use the default setup without saved settings or overrides.";
}

/** Acknowledgement of a host call alone cannot identify the loaded world. */
function describeAttempt(receipt: RunInGameOperationStatus) {
  const setup = {
    none: "No setup commands ran.",
    possible: "Setup may have changed.",
    observed: "Setup commands ran.",
  };
  const setupMessage =
    receipt.setupWrites &&
    (receipt.setupWrites !== "none" || (receipt.status !== "running" && receipt.settled)) &&
    setup[receipt.setupWrites];
  const hostMessage = describeRunHost(receipt);
  if (receipt.status === "running") {
    return ["In progress.", setupMessage, hostMessage, "Check this attempt again for an update."]
      .filter(Boolean)
      .join(" ");
  }
  function outcome() {
    if (receipt.status === "cancelled") return "Cancelled.";
    if (receipt.status === "failed") return "Start failed.";
    if (receipt.status === "uncertain" && !receipt.settled)
      return "Check again to confirm the work has finished.";
    if (receipt.host !== "returned-true") return "Outcome uncertain.";
  }
  return [outcome(), setupMessage, hostMessage].filter(Boolean).join(" ");
}

function attemptReview(receipt?: RunInGameOperationStatus) {
  if (!receipt || receipt.status === "running" || receipt.settled !== true) return "pending";
  if (settledHostUnknown(receipt)) return "host-unknown";
  if (receipt.status === "uncertain" && receipt.host === "returned-true") return "acknowledged";
  if (
    receipt.status === "failed" &&
    receipt.safeFailureCategory === "runtime-control" &&
    receipt.setupWrites === "none" &&
    receipt.host === "withheld"
  )
    return "withheld";
  return "settled";
}

/** Keep the submission controller mounted while the Game bar popover is closed. */
export function DraftGameConsole({ draft, previewNotice, ...activity }: StudioGameBarProps) {
  const run = useRunInGameLaunch(draft);
  const { latest, previous, pending, unavailable } = run.local;
  const reason = unavailable
    ? "Cannot verify the saved request in this tab."
    : !draft.origin
      ? "Waiting for the Studio connection."
      : !draft.studioStart
        ? "Draft Start is off on this daemon."
        : activity.operationControlsDisabled
          ? (activity.operationBusyLabel ?? "Wait for the current operation to finish.")
          : run.draftInvalid
            ? "Correct the draft inputs before starting another game."
            : !run.canStart
              ? "Check the pending attempt before starting another game."
              : draftProblem(draft);
  const attempts: Review["attempts"][number][] = [];
  for (const entry of [latest, previous]) {
    if (!entry) continue;
    const { attempt, receipt, error } = entry;
    const original = entry === previous || !previous;
    attempts.push({
      requestId: attempt.requestId,
      original,
      diagnosticsId: receipt?.diagnosticsId,
      review:
        pending === attempt.requestId || unavailable || error ? "pending" : attemptReview(receipt),
      inputs: describeInputs(attempt),
      comparison: entry === latest ? run.latestRelation : run.previousRelation,
      message:
        pending === attempt.requestId
          ? "Waiting for a response…"
          : (error ?? (receipt ? describeAttempt(receipt) : "Check this attempt for its outcome.")),
      onCheck:
        !draft.origin || pending || unavailable
          ? undefined
          : entry === latest
            ? run.checkRunInGame
            : run.checkPreviousRun,
      onWithdraw: entry === latest && run.canWithdraw ? run.withdrawRunInGame : undefined,
      onCancel: entry === latest && run.canCancel ? run.cancelRunInGame : undefined,
    });
  }
  return (
    <GameConsole
      {...activity}
      draftReview={{
        attempts,
        editing: [
          describeInputs(draft),
          draft.studioStart &&
            previewNotice === "changed" &&
            "Draft changed since preview. Start uses your edits.",
          draft.studioStart &&
            previewNotice === "incomplete" &&
            "Preview incomplete. Start uses the current draft.",
        ]
          .filter(Boolean)
          .join(". "),
        hideStart: !draft.studioStart,
        reason,
        onStart: reason ? undefined : run.handleRunInGame,
      }}
    />
  );
}
