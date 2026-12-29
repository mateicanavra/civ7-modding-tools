import type { GameConsoleProps } from "@swooper/mapgen-studio-ui";
import type { StudioOutputs } from "../../lib/orpc";

export type RunInGameOperationStatus = StudioOutputs["runInGame"]["start"];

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
