import {
  Bug,
  ChevronDown,
  LoaderCircle,
  Play,
  Plug,
  Radio,
  Rocket,
  RotateCw,
  Square,
  Unplug,
} from "lucide-react";
import React from "react";
import { cn } from "../../lib/utils.js";
import { Badge } from "../ui/badge.js";
import { Button } from "../ui/button.js";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import {
  formatMapConfigSaveDeployPhaseLabel,
  formatRunInGamePhaseLabel,
  type RunDisplay,
  type RunInGameRelation,
  runInGamePrimaryActionLabel,
  type SaveDisplay,
} from "./statusLabels.js";

// The Game bar is the single UI surface where live Civ7 state, Run in Game,
// and save/deploy status are co-rendered. It presents the safe public operation
// stream and exposes private diagnostics only as an explicit action when the
// server provides a diagnostics id.

/** Read-only live Civ7 runtime snapshot the console renders. */
export interface GameConsoleLiveRuntime {
  changeNotice?: string;
  status: "idle" | "ok" | "error";
  turn?: number;
  autoplayActive?: boolean;
  autoplayPaused?: boolean;
  updatedAt?: string;
  error?: string;
}

export interface GameConsoleProps {
  /** Read-only live Civ7 runtime status */
  liveRuntime?: GameConsoleLiveRuntime;
  /** A single reported pair, independent of the editable draft. */
  reportedSeeds?: {
    onRead(): void;
    reading: boolean;
    unavailable: boolean;
    pair?: {
      mapSeed: number;
      gameSeed: number;
      observedAt: string;
      turn: number;
      onCopy(): void;
      onAdopt?(): void;
    };
  };
  /** Whether a Civ7 autoplay start/stop request is in flight */
  isAutoplayActionRunning?: boolean;
  /** Review a start or stop currently active autoplay. */
  onToggleAutoplay?: () => void;
  /** A read-only check is always distinct from an explicit new start. */
  autoplayReview?: {
    message?: string;
    onCheck(): void;
    onDismiss(): void;
    onStart?: () => void;
  };
  onToggleLive?: () => void;
  isWatching?: boolean;
  /** Whether any studio/game operation is in flight (shared control gating) */
  operationControlsDisabled: boolean;
  /** Visible reason shown when shared operation gates disable game controls */
  operationBusyLabel?: string | null;
  /** Whether Civ7 Run in Game is currently running */
  isRunInGameRunning: boolean;
  /** Request-correlated Civ7 Run in Game status */
  runInGameStatus?: RunDisplay | null;
  /** Whether the recorded operation matches the current authored Studio state */
  runInGameCurrentRelation?: RunInGameRelation;
  /** Submitted attempts are independent of other activity on the same host. */
  draftReview?: {
    editing: string;
    /** Keep request recovery mounted when this daemon does not offer new Starts. */
    hideStart?: boolean;
    reason?: string;
    onStart?: () => void;
    attempts: ReadonlyArray<{
      requestId: string;
      original: boolean;
      inputs: string;
      setupDetails?: React.ReactNode;
      warning?: string;
      comparison: "matches" | "different" | "invalid";
      message: string;
      /** Keep the latest check in front unless its outcome has a compact summary. */
      review: "pending" | "acknowledged" | "withheld" | "host-unknown" | "settled";
      diagnosticsId?: string;
      onCheck?: () => void;
      onCancel?: () => void;
      onWithdraw?: () => void;
    }>;
  };
  /** Omit when the host only displays Run in Game history. */
  onRunInGame?: () => void;
  /** Whether the current config must be corrected before Run in Game can start. */
  runInGameDisabled?: boolean;
  /** User-facing explanation for a disabled Run in Game action. */
  runInGameDisabledReason?: string;
  /** Callback to copy current Civ7 Run in Game diagnostics */
  onCopyRunInGameDiagnostics?: () => void;
  /** Current config save/deploy status */
  saveDeployStatus?: SaveDisplay | null;
  /** Initial open state for the status hang-off (tests + dev affordance). */
  defaultStatusOpen?: boolean;
}

/**
 * Autoplay glyph: one play triangle wrapped by the clockwise repeat loop —
 * "keep playing forward". Composed from lucide parts because no single glyph
 * carries both. The `!` overrides beat the Button's `[&_svg]:size-3.5` rule.
 */
const AutoplayGlyph: React.FC = () => (
  <span aria-hidden="true" className="relative inline-flex h-4 w-4 items-center justify-center">
    <RotateCw className="!h-4 !w-4" />
    <Play className="absolute !h-[7px] !w-[7px] translate-x-[0.5px] fill-current" strokeWidth={0} />
  </span>
);

export const GameConsole: React.FC<GameConsoleProps> = ({
  liveRuntime,
  reportedSeeds,
  isAutoplayActionRunning = false,
  onToggleAutoplay,
  autoplayReview,
  onToggleLive,
  isWatching = false,
  operationControlsDisabled,
  operationBusyLabel,
  isRunInGameRunning,
  runInGameStatus,
  runInGameCurrentRelation = "unknown",
  draftReview,
  onRunInGame,
  runInGameDisabled = false,
  runInGameDisabledReason,
  onCopyRunInGameDiagnostics,
  saveDeployStatus,
  defaultStatusOpen = false,
}) => {
  // The hang-off is a Radix Popover (E3 rebuild of the hand-rolled popup):
  // Radix owns positioning, outside-click/Escape dismissal, and the trigger's
  // aria wiring — opening anything else IS an outside click, so it never
  // stacks against the header's setup-disclosure row. The open state stays
  // CONTROLLED here because the chip's own chrome reads it (active border +
  // chevron rotation).
  const [statusOpen, setStatusOpen] = React.useState(defaultStatusOpen);
  const textPrimary = "text-foreground";
  const textMuted = "text-muted-foreground/70";
  const eyebrowClass = cn("text-label font-medium uppercase tracking-wider", textMuted);
  // The "stale vs live game" emphasis is a warning about data, so it uses the
  // `warning` token (not the slate identity accent).
  const liveDotClass =
    liveRuntime?.status === "ok"
      ? "bg-success"
      : liveRuntime?.status === "error"
        ? "bg-destructive"
        : "bg-muted-foreground";
  const turn =
    liveRuntime?.status === "ok" && liveRuntime.turn !== undefined
      ? `Turn ${liveRuntime.turn}`
      : undefined;
  const [latestAttempt, earlierAttempt] = draftReview?.attempts ?? [];
  const activeAfterUnknown = Boolean(turn && latestAttempt?.review === "host-unknown");
  const inHistory =
    latestAttempt?.review === "acknowledged" ||
    latestAttempt?.review === "withheld" ||
    activeAfterUnknown;
  // Another caller's activity and an unchecked local attempt still need attention.
  const historicalRun =
    activeAfterUnknown &&
    runInGameStatus?.settledHostUnknown &&
    runInGameStatus.requestId === latestAttempt?.requestId &&
    runInGameStatus.diagnosticsId === latestAttempt?.diagnosticsId;
  const liveText =
    liveRuntime?.status === "ok"
      ? [liveRuntime.changeNotice, turn ?? "Connected"].filter(Boolean).join(" · ")
      : liveRuntime?.status === "error"
        ? (liveRuntime.error ?? "Live unavailable")
        : "Live idle";
  const bindingNote =
    liveRuntime?.status === "ok"
      ? "Studio can see the game but can’t verify which map was loaded."
      : undefined;
  const runInGamePhaseLabel = runInGameStatus
    ? formatRunInGamePhaseLabel(runInGameStatus.phase)
    : "Run in Game";
  const runInGameSafeFailureCategory =
    runInGameStatus?.phase === "uncertain" ? undefined : runInGameStatus?.safeFailureCategory;
  const runInGameStateLabel =
    runInGameStatus && !isRunInGameRunning && !draftReview
      ? runInGameCurrentRelation === "stale"
        ? "Draft edited"
        : runInGameCurrentRelation === "current"
          ? "Draft unchanged"
          : "Previous"
      : null;
  const runInGameFailed =
    runInGameStatus?.phase === "failed" || runInGameStatus?.phase === "cancelled";
  const runInGameDotClass =
    runInGameCurrentRelation === "stale" || runInGameStatus?.phase === "uncertain"
      ? "bg-warning"
      : runInGameFailed
        ? "bg-destructive"
        : isRunInGameRunning
          ? "bg-warning"
          : "bg-muted-foreground";
  const runInGameButtonText = runInGamePrimaryActionLabel(
    runInGameStatus,
    runInGameCurrentRelation
  );
  const runInGameRetryRefused =
    runInGameStatus?.phase === "uncertain" ||
    ((runInGameStatus?.phase === "failed" || runInGameStatus?.phase === "cancelled") &&
      runInGameCurrentRelation !== "stale" &&
      !runInGameStatus.canRetry);
  const pair = reportedSeeds?.pair;
  const autoplayControlDisabled =
    operationControlsDisabled ||
    isAutoplayActionRunning ||
    liveRuntime?.status !== "ok" ||
    liveRuntime.autoplayActive === undefined ||
    !onToggleAutoplay;
  // Icon-only contract (Pass-4): the start/stop/in-flight wording the label
  // used to carry lives entirely in the accessible name + tooltip.
  const autoplayTitle = isAutoplayActionRunning
    ? "Autoplay request in flight"
    : operationControlsDisabled && operationBusyLabel
      ? operationBusyLabel
      : liveRuntime?.autoplayActive
        ? `Stop Civ7 autoplay${liveRuntime.autoplayPaused ? " (paused)" : ""}`
        : "Review autoplay start";
  const liveTitle = isWatching ? "Stop watching Civ VII" : "Watch Civ VII";
  const playReason = operationControlsDisabled
    ? (operationBusyLabel ?? "An operation is in progress.")
    : draftReview?.reason;
  const playHelp =
    playReason ?? "Start the current draft from Civ VII’s main menu. No Save or preview required.";
  const saveDeployLabel = saveDeployStatus
    ? formatMapConfigSaveDeployPhaseLabel(saveDeployStatus.phase)
    : null;
  const saveDeployActive = saveDeployStatus?.active;
  const saveDeployDotClass =
    saveDeployStatus?.phase === "failed"
      ? "bg-destructive"
      : saveDeployStatus?.phase === "complete"
        ? "bg-success"
        : "bg-warning";
  // The chip's ONE dot folds every tracked operation into a single color:
  // any failure wins, then in-flight/stale warnings, then live health.
  const combinedDotClass =
    liveRuntime?.status === "error" || runInGameFailed || saveDeployStatus?.phase === "failed"
      ? "bg-destructive"
      : isRunInGameRunning ||
          saveDeployActive ||
          saveDeployStatus?.phase === "saved-with-warning" ||
          saveDeployStatus?.phase === "unknown" ||
          (!historicalRun &&
            (runInGameStatus?.phase === "uncertain" || runInGameCurrentRelation === "stale"))
        ? "bg-warning"
        : liveRuntime?.status === "ok"
          ? "bg-success"
          : "bg-muted-foreground";
  // Activity overrides the turn readout: while something is in
  // flight the chip narrates the phase, then settles back to the live line.
  const chipText = isRunInGameRunning
    ? runInGamePhaseLabel
    : saveDeployActive
      ? (saveDeployLabel ?? liveText)
      : liveText;
  const chipTitle = [
    `Live: ${liveText}`,
    bindingNote,
    liveRuntime?.autoplayActive
      ? `Autoplay active${liveRuntime.autoplayPaused ? " (paused)" : ""}`
      : null,
    runInGameStatus && !historicalRun ? `Run in Game: ${runInGamePhaseLabel}` : null,
    historicalRun ? null : runInGameStatus?.hostMessage,
    runInGameStateLabel ? `Studio state: ${runInGameStateLabel}` : null,
    saveDeployStatus ? `Save/Deploy: ${saveDeployLabel}` : null,
    "Click to expand game status",
  ]
    .filter(Boolean)
    .join("\n");
  // The labeled CTA keeps the full operation story in its accessible name:
  // dynamic action ("Run in Game" or "Retry Run") first.
  const runInGameTitle = [
    runInGameButtonText,
    runInGameStatus ? `Run in Game: ${runInGamePhaseLabel}` : "Launches the current config in Civ7",
    runInGameStatus?.requestId ? `Request: ${runInGameStatus.requestId}` : null,
    runInGameStatus?.hostMessage,
    runInGameStateLabel ? `Studio state: ${runInGameStateLabel}` : null,
    runInGameSafeFailureCategory ? `Failure category: ${runInGameSafeFailureCategory}` : null,
    runInGameStatus?.diagnosticsId ? `Diagnostics: ${runInGameStatus.diagnosticsId}` : null,
    runInGameDisabled && runInGameDisabledReason
      ? runInGameDisabledReason
      : operationControlsDisabled && operationBusyLabel
        ? operationBusyLabel
        : null,
  ]
    .filter(Boolean)
    .join("\n");
  const otherRequest =
    latestAttempt &&
    runInGameStatus &&
    latestAttempt.requestId !== runInGameStatus.requestId &&
    earlierAttempt?.requestId !== runInGameStatus.requestId;
  // A status read may be newer than the last check in this tab. Keep it distinct.
  const showSharedRun =
    !draftReview ||
    (runInGameStatus &&
      (!latestAttempt ||
        otherRequest ||
        (latestAttempt.review === "pending" &&
          runInGameStatus.requestId === latestAttempt.requestId &&
          !isRunInGameRunning)));
  const checkAutoplay = autoplayReview ? (
    <Button
      variant="outline"
      size="sm"
      onClick={autoplayReview.onCheck}
      disabled={isAutoplayActionRunning}
    >
      Check autoplay start
    </Button>
  ) : null;
  function renderAttempt(attempt: NonNullable<typeof latestAttempt>) {
    return (
      <section
        key={attempt.requestId}
        aria-label={attempt.original ? "Previous attempt" : "Latest attempt"}
        className="flex flex-col gap-1.5 px-3 py-2.5"
      >
        <p className="text-data text-muted-foreground">
          <span className="font-medium text-foreground">
            {attempt.original ? "Original" : "Latest"} ·{" "}
          </span>
          {attempt.comparison === "matches"
            ? "Matches the current draft."
            : attempt.comparison === "different"
              ? "Differs from the current draft."
              : "Cannot compare while the draft has invalid inputs."}
        </p>
        <p role="status" className="text-data">
          {attempt.message}
        </p>
        {attempt !== latestAttempt && attempt.warning ? (
          <p className="text-data text-warning">{attempt.warning}</p>
        ) : null}
        {attempt.setupDetails}
        {attempt.onWithdraw ? (
          <p className="text-data text-muted-foreground">
            Withdrawal blocks a late request only if the host has not admitted it. A start already
            in progress will continue.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={!attempt.onCheck} onClick={attempt.onCheck}>
            {attempt.original ? "Check original attempt" : "Check latest attempt"}
          </Button>
          {attempt.onWithdraw ? (
            <Button size="sm" variant="outline" onClick={attempt.onWithdraw}>
              Withdraw pending request
            </Button>
          ) : attempt.onCancel ? (
            <Button size="sm" variant="outline" onClick={attempt.onCancel}>
              Cancel start
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <div className="relative inline-flex min-w-0 max-w-full items-center gap-2">
      <span className="sr-only" aria-live="polite">
        {liveText}
      </span>
      {/* Hover text lives on ONE surface (the Radix tooltip); the accessible
          name mirrors the full merged status via aria-label. The native
          `title` mirrors are gone — they rendered the browser tooltip ON TOP
          of the Radix one (E3 hover-text dedupe). */}
      <Popover
        open={statusOpen || Boolean(autoplayReview?.message)}
        onOpenChange={(open) => {
          setStatusOpen(open);
          if (!open) autoplayReview?.onDismiss();
        }}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={chipTitle}
                className={cn(
                  "inline-flex h-7 min-w-0 max-w-[280px] cursor-pointer items-center gap-2 rounded border px-2 transition-colors hover:bg-accent",
                  statusOpen ? "border-input bg-accent" : "border-transparent"
                )}
              >
                <Radio className={cn("w-3.5 h-3.5", textMuted)} />
                <div className={cn("w-2 h-2 shrink-0 rounded-full", combinedDotClass)} />
                <span className={cn("truncate text-data font-medium", textPrimary)}>
                  {chipText}
                </span>
                {liveRuntime?.autoplayActive ? (
                  <Badge variant="warning" className="shrink-0">
                    Auto
                  </Badge>
                ) : null}
                <ChevronDown
                  className={cn(
                    "h-3 w-3 shrink-0",
                    textMuted,
                    "transition-transform",
                    statusOpen && "rotate-180"
                  )}
                />
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent className="whitespace-pre-line">{chipTitle}</TooltipContent>
        </Tooltip>

        {operationControlsDisabled && operationBusyLabel ? (
          <Badge variant="warning" className="shrink-0" title={operationBusyLabel}>
            Busy
          </Badge>
        ) : null}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              onClick={onToggleAutoplay}
              disabled={autoplayControlDisabled}
              aria-label={autoplayTitle}
              className={cn(
                "shrink-0",
                liveRuntime?.autoplayActive && "border-warning/60 text-warning"
              )}
            >
              {isAutoplayActionRunning ? (
                <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
              ) : liveRuntime?.autoplayActive ? (
                <Square className="w-3.5 h-3.5" />
              ) : (
                <AutoplayGlyph />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{autoplayTitle}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              onClick={onToggleLive}
              disabled={!onToggleLive}
              aria-label={liveTitle}
              aria-pressed={isWatching}
              className="shrink-0"
            >
              {isWatching ? <Unplug className="w-3.5 h-3.5" /> : <Plug className="w-3.5 h-3.5" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {isWatching
              ? "Stop receiving live updates"
              : "Watch the current game. Play works without watching."}
          </TooltipContent>
        </Tooltip>

        {draftReview && !draftReview.hideStart && !turn ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex shrink-0">
                <Button
                  aria-label="Play"
                  aria-description={playHelp}
                  disabled={!draftReview.onStart || operationControlsDisabled}
                  onClick={() => {
                    setStatusOpen(true);
                    draftReview.onStart?.();
                  }}
                >
                  <Play className="h-3 w-3" />
                  Play
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>{playHelp}</TooltipContent>
          </Tooltip>
        ) : null}

        {onRunInGame && !draftReview ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                onClick={onRunInGame}
                disabled={operationControlsDisabled || runInGameDisabled || runInGameRetryRefused}
                aria-label={runInGameTitle}
                className={isRunInGameRunning ? "shrink-0 opacity-70 cursor-wait" : "shrink-0"}
              >
                <Rocket className="w-3 h-3" />
                <span>{isRunInGameRunning ? "Playing..." : "Play"}</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent className="whitespace-pre-line">{runInGameTitle}</TooltipContent>
          </Tooltip>
        ) : null}

        {/* The expanded status panel — Radix renders it (portaled) only while
          open, anchored under the chip trigger; the className overrides the
          PopoverContent defaults back to today's panel chrome (w-80, flush
          sections instead of padding, translucent popover tier). */}
        <PopoverContent
          aria-label="Expanded game status"
          align="start"
          sideOffset={14}
          className="w-80 max-h-[var(--radix-popover-content-available-height)] overflow-y-auto bg-popover/95 p-0 backdrop-blur-sm"
        >
          <div className="flex flex-col divide-y divide-border-subtle">
            {/* Live runtime */}
            <div className="flex flex-col gap-1.5 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className={cn("h-2 w-2 shrink-0 rounded-full", liveDotClass)} />
                <span className={cn("truncate text-data font-medium", textPrimary)}>
                  {liveText}
                </span>
                {liveRuntime?.autoplayActive ? (
                  <Badge variant="warning">
                    Auto{liveRuntime.autoplayPaused ? " (paused)" : ""}
                  </Badge>
                ) : null}
                {bindingNote ? (
                  <span className="ml-auto shrink-0 text-label text-muted-foreground">
                    Map unverified
                  </span>
                ) : null}
              </div>
              {reportedSeeds && liveRuntime?.status === "ok" && turn ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={reportedSeeds.onRead}
                      disabled={reportedSeeds.reading}
                    >
                      {reportedSeeds.reading ? "Reading Civ seeds…" : "Read Civ seeds"}
                    </Button>
                    {pair ? (
                      <Button variant="outline" size="sm" onClick={pair.onCopy}>
                        Copy Civ seeds
                      </Button>
                    ) : null}
                    {pair?.onAdopt ? (
                      <Button variant="outline" size="sm" onClick={pair.onAdopt}>
                        Use both seeds
                      </Button>
                    ) : null}
                  </div>
                  {reportedSeeds.unavailable ? (
                    <p role="status" className="text-data text-muted-foreground">
                      Could not read both seeds. Check the current turn and try again.
                    </p>
                  ) : null}
                  {pair ? (
                    <div
                      role="status"
                      aria-label="Civ settings"
                      className="select-text space-y-1 text-data"
                    >
                      <p className="text-muted-foreground">
                        Civ settings · Turn {pair.turn} ·{" "}
                        <time dateTime={pair.observedAt}>
                          {new Date(pair.observedAt).toLocaleString()}
                        </time>
                      </p>
                      <p className="font-mono">
                        Map seed {pair.mapSeed}
                        <br />
                        Game seed {pair.gameSeed}
                      </p>
                      <p className="text-muted-foreground">
                        A Studio map can use a different map seed. Your draft is unchanged.
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {autoplayReview?.message ? (
              <div className="flex flex-col gap-1.5 px-3 py-2.5">
                <span className={eyebrowClass}>Autoplay</span>
                <p role="status" className="text-data break-words">
                  {autoplayReview.message}
                </p>
                {autoplayReview.onStart ? (
                  <p className="text-data text-muted-foreground">
                    New autoplay uses the current game settings.
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {checkAutoplay}
                  {autoplayReview.onStart ? (
                    <Button
                      size="sm"
                      onClick={autoplayReview.onStart}
                      disabled={operationControlsDisabled || isAutoplayActionRunning}
                    >
                      Start new autoplay
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {latestAttempt?.warning ? (
              <p role="status" className="px-3 py-2 text-data text-warning">
                {latestAttempt.warning}
              </p>
            ) : null}
            {latestAttempt && !inHistory ? renderAttempt(latestAttempt) : null}
            {draftReview ? (
              <section aria-label="Current draft" className="flex flex-col gap-1.5 px-3 py-2.5">
                {latestAttempt?.review === "acknowledged" ? (
                  <p role="status" className="text-data text-muted-foreground">
                    {latestAttempt.comparison === "different"
                      ? "Draft changed since Start was acknowledged."
                      : latestAttempt.comparison === "matches"
                        ? "Start acknowledged for this draft."
                        : "Start acknowledged. Cannot compare this draft."}
                    {!bindingNote ? " Map unverified." : null}
                  </p>
                ) : null}
                {turn ? (
                  <>
                    <p className="text-data" role="status">
                      {activeAfterUnknown && latestAttempt?.comparison === "different"
                        ? "Draft changed. "
                        : null}
                      Keep editing here.
                      {!operationControlsDisabled && latestAttempt?.comparison !== "invalid" ? (
                        <>
                          {" "}
                          Use <strong>Run</strong> to preview your changes.
                        </>
                      ) : null}
                    </p>
                    <p className="text-data text-muted-foreground">
                      To start a new game, return to Civ’s main menu first.
                    </p>
                  </>
                ) : (
                  <>
                    {latestAttempt?.review === "withheld" ? (
                      <p role="status" className="text-data">
                        Last Start withheld. No setup commands ran.
                      </p>
                    ) : null}
                    {latestAttempt?.review === "host-unknown" && draftReview.onStart ? (
                      <p className="text-data">Check Civ before starting a new game.</p>
                    ) : null}
                    <p className="text-data break-words">{draftReview.editing}</p>
                    {draftReview.reason ? (
                      <p className="text-data text-muted-foreground">{draftReview.reason}</p>
                    ) : null}
                  </>
                )}
              </section>
            ) : null}
            {showSharedRun ? (
              <div className="flex flex-col gap-1.5 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={eyebrowClass}>
                    {draftReview ? "Shared activity" : "Run in Game"}
                  </span>
                  {!onRunInGame && !draftReview ? (
                    <span className={cn("text-data", textMuted)}>Unavailable</span>
                  ) : null}
                </div>
                {runInGameStatus ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", runInGameDotClass)} />
                      <span className={cn("text-data font-medium", textPrimary)}>
                        {runInGamePhaseLabel}
                      </span>
                      {otherRequest ? (
                        <span className={cn("text-label", textMuted)}>Other request</span>
                      ) : null}
                      {runInGameStateLabel ? (
                        <span
                          className={cn(
                            "rounded border px-1 py-0.5 text-label",
                            runInGameCurrentRelation === "stale"
                              ? "border-warning/40 text-warning"
                              : "border-border text-muted-foreground"
                          )}
                        >
                          {runInGameStateLabel}
                        </span>
                      ) : null}
                    </div>
                    {runInGameStatus.hostMessage ? (
                      <p className="text-data">{runInGameStatus.hostMessage}</p>
                    ) : null}
                  </>
                ) : onRunInGame ? (
                  <span className={cn("text-data", textMuted)}>No run yet</span>
                ) : null}
              </div>
            ) : null}
            {/* Save & deploy operation */}
            {saveDeployStatus ? (
              <div className="flex flex-col gap-1.5 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className={eyebrowClass}>Save &amp; Deploy</span>
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", saveDeployDotClass)} />
                  <span className={cn("text-data font-medium", textPrimary)}>
                    {saveDeployLabel}
                  </span>
                </div>
                {saveDeployStatus.phase === "saved-with-warning" ? (
                  <p className={cn("text-label", textMuted)}>
                    {saveDeployStatus.safeFailureCategory === "cleanup"
                      ? "Deployed. Cleanup failed."
                      : "Deployed before the service stopped."}
                  </p>
                ) : saveDeployStatus.phase === "failed" ? (
                  <p className="text-label text-destructive">
                    Failure category: {saveDeployStatus.safeFailureCategory}
                  </p>
                ) : null}
              </div>
            ) : null}

            {latestAttempt ||
            runInGameStatus ||
            saveDeployStatus ||
            (checkAutoplay && !autoplayReview?.message) ? (
              <details className="text-data">
                <summary className="cursor-pointer px-3 py-2.5 text-muted-foreground hover:text-foreground">
                  History and diagnostics
                  {earlierAttempt?.review === "pending" ? " · Check earlier attempt" : ""}
                </summary>
                {inHistory && latestAttempt ? renderAttempt(latestAttempt) : null}
                {earlierAttempt ? renderAttempt(earlierAttempt) : null}
                <div className="flex flex-col gap-2 px-3 pb-3">
                  {draftReview?.attempts.map((attempt) => (
                    <div
                      key={attempt.requestId}
                      aria-label={attempt.original ? "Original request" : "Latest request"}
                      role="group"
                    >
                      <span className={eyebrowClass}>
                        {attempt.original ? "Original request" : "Latest request"}
                      </span>
                      <p className="break-words">{attempt.inputs}</p>
                      <p className={cn("text-label break-all", textMuted)}>{attempt.requestId}</p>
                    </div>
                  ))}
                  {runInGameStatus ? (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className={eyebrowClass}>Shared activity</span>
                        {onCopyRunInGameDiagnostics ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={onCopyRunInGameDiagnostics}
                                aria-label="Copy Run in Game diagnostics"
                              >
                                <Bug className="w-3.5 h-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Copy Run in Game diagnostics</TooltipContent>
                          </Tooltip>
                        ) : null}
                      </div>
                      {!showSharedRun ? (
                        <p>
                          {runInGamePhaseLabel}. {runInGameStatus.hostMessage}
                        </p>
                      ) : null}
                      <span className={cn("break-all text-label", textMuted)}>
                        {runInGameStatus.requestId}
                      </span>
                      {runInGameSafeFailureCategory ? (
                        <p className="text-label text-destructive">
                          {runInGameSafeFailureCategory}
                        </p>
                      ) : null}
                      {runInGameStatus.diagnosticsId ? (
                        <p className={cn("text-label break-all", textMuted)}>
                          Diagnostics: {runInGameStatus.diagnosticsId}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                  {saveDeployStatus?.requestId ? (
                    <p className="text-label break-all text-muted-foreground">
                      Save &amp; Deploy · {saveDeployStatus.requestId}
                    </p>
                  ) : null}
                  {!autoplayReview?.message ? checkAutoplay : null}
                </div>
              </details>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
};
