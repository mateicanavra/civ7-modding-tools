import type { RunInGameOperationStatus } from "@/features/runInGame/status";

/** A receipt without host evidence. The category alone cannot establish dispatch. */
export function uncertainRun(requestId: string) {
  return {
    requestId,
    diagnosticsId: `details-${requestId}`,
    phase: "uncertain",
    status: "uncertain",
    safeFailureCategory: "attribution",
    recoveryActions: ["copy-diagnostics", "retry-status"],
  } satisfies RunInGameOperationStatus;
}
