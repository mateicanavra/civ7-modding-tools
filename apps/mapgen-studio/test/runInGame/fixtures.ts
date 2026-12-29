import type { RunInGameOperationStatus } from "@/features/runInGame/status";

/** The launch was sent, but the loaded map could not be tied to this request. */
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
