import { GameConsole, type GameConsoleProps } from "@civ7/mapgen-studio-ui";
import type { RunAttempt } from "../features/runInGame/session";
import {
  describeRunHost,
  describeRunWarning,
  type RunInGameOperationStatus,
  settledHostUnknown,
} from "../features/runInGame/status";
import { useRunInGameLaunch } from "./hooks/useRunInGameLaunch";
import { describeSetupIssue, SetupReadback } from "./SetupReadback";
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

/** Acknowledgement of a host call alone cannot identify the loaded world. */
function describeAttempt(receipt: RunInGameOperationStatus, attempt: RunAttempt) {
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
      return receipt.safeFailureCategory === "ownership"
        ? "No final result yet. If the original session stopped before recording one, checking again cannot recover it."
        : "Check again to confirm the work has finished.";
    if (receipt.host !== "returned-true") return "Outcome uncertain.";
  }
  return [outcome(), describeSetupIssue(receipt, attempt), setupMessage, hostMessage]
    .filter(Boolean)
    .join(" ");
}

function attemptReview(receipt?: RunInGameOperationStatus) {
  if (!receipt || receipt.status === "running" || receipt.settled !== true) return "pending";
  if (settledHostUnknown(receipt)) return "host-unknown";
  if (
    receipt.host === "returned-true" &&
    (receipt.status === "acknowledged" || receipt.status === "uncertain")
  )
    return "acknowledged";
  if (
    !receipt.setupIssue &&
    receipt.status === "failed" &&
    receipt.safeFailureCategory === "runtime-control" &&
    receipt.setupWrites === "none" &&
    receipt.host === "withheld"
  )
    return "withheld";
  return "settled";
}

function recoveryHint(run: ReturnType<typeof useRunInGameLaunch>) {
  const { latest, previous, pending } = run.local;
  if (pending) return "Waiting for Studio to respond.";
  if (!run.outstanding) return "Wait for the current operation to finish.";
  if (run.outstanding === previous)
    return "Open History and diagnostics and choose Check original attempt for the earlier request.";
  if (run.canWithdraw) return "Check again or withdraw the pending request.";
  const receipt = latest?.receipt;
  if (
    latest?.missingAt ||
    (receipt?.status === "uncertain" && receipt.safeFailureCategory === "ownership")
  )
    return "The outcome is unknown. You can keep editing in this tab. Play needs a final result.";
  return previous
    ? "Choose Check latest attempt for the most recent Play."
    : "Choose Check original attempt before starting another game.";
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
        ? "This Studio connection does not offer Play. Check that the Mods folder exists and is accessible, then restart local Studio."
        : activity.operationControlsDisabled
          ? (activity.operationBusyLabel ?? "Wait for the current operation to finish.")
          : (run.startProblem ?? (!run.canStart ? recoveryHint(run) : undefined));
  const attempts: Review["attempts"][number][] = [];
  for (const entry of [latest, previous]) {
    if (!entry) continue;
    const { attempt, receipt, error } = entry;
    const original = entry === previous || !previous;
    attempts.push({
      requestId: attempt.requestId,
      original,
      diagnosticsId: receipt?.diagnosticsId,
      warning: receipt && describeRunWarning(receipt),
      review:
        pending === attempt.requestId || unavailable || error ? "pending" : attemptReview(receipt),
      inputs: describeInputs(attempt),
      setupDetails: <SetupReadback sample={receipt?.preHostSetup} />,
      comparison: entry === latest ? run.latestRelation : run.previousRelation,
      message:
        pending === attempt.requestId
          ? "Waiting for a response…"
          : (error ??
            (receipt ? describeAttempt(receipt, attempt) : "Check this attempt for its outcome.")),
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
            "Draft changed since preview. Play uses your edits.",
          draft.studioStart &&
            previewNotice === "incomplete" &&
            "Preview incomplete. Play uses the current draft.",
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
