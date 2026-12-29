import type { GameConsoleProps } from "@swooper/mapgen-studio-ui";
import type { StudioOutputs } from "../../lib/orpc";

export type RunInGameOperationStatus = StudioOutputs["runInGame"]["start"];

type RunInGamePhase = RunInGameOperationStatus["phase"];
type RunInGameOperationKind = RunInGameOperationStatus["status"];

// Presentation labels live in `@swooper/mapgen-studio-ui`; this file keeps the
// app-side phase classification used by run-in-game state plumbing.

const TERMINAL_PHASES = new Set<RunInGamePhase>(["completed", "failed", "cancelled", "uncertain"]);

/** Reports when a Run in Game phase can no longer advance. */
export function isRunInGameTerminalPhase(phase: RunInGamePhase): boolean {
  return TERMINAL_PHASES.has(phase);
}

/** Collapses lifecycle detail into the operation kind consumed by Studio presentation. */
export function kindForRunInGamePhase(phase: RunInGamePhase): RunInGameOperationKind {
  if (phase === "uncertain") return "uncertain";
  if (phase === "completed") return "completed";
  if (phase === "failed") return "failed";
  if (phase === "cancelled") return "cancelled";
  return "running";
}

/** Pass through the advertised retry choice, never unrelated recovery actions or private evidence. */
export function runDisplay(
  status: RunInGameOperationStatus | null
): GameConsoleProps["runInGameStatus"] {
  if (!status) return null;
  return {
    phase: status.phase,
    requestId: status.requestId,
    diagnosticsId: status.diagnosticsId,
    canRetry: status.status === "failed" && status.recoveryActions.includes("retry-run"),
    ...("safeFailureCategory" in status ? { safeFailureCategory: status.safeFailureCategory } : {}),
  };
}
