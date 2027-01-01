const saveLabels = {
  idle: "Save",
  submitting: "Submitting",
  queued: "Queued",
  saving: "Saving",
  deploying: "Deploying",
  complete: "Saved",
  "saved-with-warning": "Saved with warning",
  failed: "Save Failed",
  unknown: "Save/deploy status unknown",
} as const;

const runLabels = {
  "admitting-config": "Admitting Config",
  "generating-artifacts": "Generating",
  deploying: "Deploying",
  "starting-game": "Starting Game",
  "observing-runtime": "Observing Runtime",
  failed: "Failed",
  cancelled: "Cancelled",
  acknowledged: "Start acknowledged",
  uncertain: "Run outcome uncertain",
} as const;

export type SaveDisplay = Readonly<{
  phase: keyof typeof saveLabels;
  requestId: string;
  active: boolean;
  safeFailureCategory?: string;
}>;

export type RunDisplay = Readonly<{
  phase: keyof typeof runLabels;
  requestId: string;
  diagnosticsId?: string;
  hostMessage?: string;
  settledHostUnknown?: boolean;
  safeFailureCategory?: string;
  canRetry: boolean;
}>;

export type RunInGameRelation = "current" | "stale" | "unknown";

/** Compact Save and Deploy phase shared by the recipe panel and game console. */
export function formatMapConfigSaveDeployPhaseLabel(phase: SaveDisplay["phase"]): string {
  return saveLabels[phase];
}

/** Compact Run in Game phase shown while an operation is active. */
export function formatRunInGamePhaseLabel(phase: RunDisplay["phase"]): string {
  return runLabels[phase];
}

/** Stale results invite a fresh run, never a retry of the old inputs. */
export function runInGamePrimaryActionLabel(
  run?: RunDisplay | null,
  relation: RunInGameRelation = "unknown"
): string {
  if (!run) return "Run in Game";
  if (run.phase !== "failed" && run.phase !== "cancelled")
    return formatRunInGamePhaseLabel(run.phase);
  if (relation === "stale") return "Run Current";
  return run.canRetry ? "Retry Run" : "Run Unavailable";
}
