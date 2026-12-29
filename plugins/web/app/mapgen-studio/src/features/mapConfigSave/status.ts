import type { GameConsoleProps } from "@civ7/mapgen-studio-ui";
import type { StudioOutputs } from "../../lib/orpc";

export type MapConfigSaveDeployStatus = StudioOutputs["saveDeploy"]["start"];
type FailedStatus = Extract<MapConfigSaveDeployStatus, { ok: false }>;

export type SaveDeploySafeFailureCategory = FailedStatus["safeFailureCategory"];

type SaveDeployTerminalStatus = Extract<
  MapConfigSaveDeployStatus,
  { status: "complete" | "failed" }
>;

/** Narrows a save/deploy status once no later operation event should replace it. */
export function isSaveDeployTerminal(
  status: MapConfigSaveDeployStatus
): status is SaveDeployTerminalStatus {
  return status.status === "complete" || status.status === "failed";
}

/** Maps internal safe-failure categories to bounded user-facing operation messages. */
export function saveDeployFailureMessage(category: SaveDeploySafeFailureCategory): string {
  switch (category) {
    case "request-validation":
      return "Save/Deploy request could not be accepted.";
    case "ownership":
      return "Studio could not confirm exclusive access to this installation.";
    case "dependency-unavailable":
      return "Save/Deploy dependency is unavailable.";
    case "config-exists":
      return "That map ID is already in use. Choose a different name.";
    case "source-conflict":
      return "The project map changed or is missing. Your edits are still here. Use Save & Deploy As or reopen the project map.";
    case "save":
      return "Saving the map configuration failed.";
    case "deployment":
      return "Deploying the map configuration failed.";
    case "cleanup":
      return "Save/Deploy recovery failed.";
    case "internal-defect":
      return "Save/Deploy failed.";
  }
}

/** The console displays public progress, not an operation record. */
export function saveDisplay(
  status: MapConfigSaveDeployStatus | null,
  pendingRequestId: string | null = null
): GameConsoleProps["saveDeployStatus"] {
  if (pendingRequestId && status?.status !== "running" && status?.requestId !== pendingRequestId) {
    return { phase: "submitting", requestId: pendingRequestId, active: true };
  }
  if (!status) return null;
  return {
    phase:
      status.status === "failed" && (status.saved === undefined || status.deployed === undefined)
        ? "unknown"
        : status.status === "failed" && status.saved && status.deployed
          ? "saved-with-warning"
          : status.phase,
    requestId: status.requestId,
    active: status.status === "running",
    ...(!status.ok ? { safeFailureCategory: status.safeFailureCategory } : {}),
  };
}
