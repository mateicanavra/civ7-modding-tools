import type { MapConfigSaveDeployStatus } from "@/features/mapConfigSave/status";

export function completeStatus(requestId: string) {
  return {
    requestId,
    ok: true,
    phase: "complete",
    status: "complete",
    saved: true,
    deployed: true,
    recoveryActions: ["copy-diagnostics"],
  } satisfies MapConfigSaveDeployStatus;
}

export function runningStatus(
  requestId: string,
  phase: "queued" | "saving" | "deploying" = "deploying"
) {
  return {
    requestId,
    ok: true,
    phase,
    status: "running",
    recoveryActions: ["retry-status"],
  } satisfies MapConfigSaveDeployStatus;
}

export function failedStatus(requestId: string) {
  return {
    requestId,
    ok: false,
    phase: "failed",
    status: "failed",
    saved: true,
    deployed: false,
    safeFailureCategory: "deployment",
    recoveryActions: ["inspect-deploy-output", "copy-diagnostics"],
  } satisfies MapConfigSaveDeployStatus;
}
