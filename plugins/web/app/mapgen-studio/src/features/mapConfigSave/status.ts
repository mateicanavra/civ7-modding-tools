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

/** The project write and installation can each be unconfirmed, even on a terminal receipt. */
export function incompleteSaveMessage(status: SaveDeployTerminalStatus): string | undefined {
  if (status.saved === undefined) {
    if (status.deployed === undefined) {
      return "Save and deployment status unknown. Export your draft. Check the project copy and installed files separately.";
    }
    const deployment = status.deployed ? "Deployed" : "Not deployed";
    return `Save status unknown. ${deployment}. Export your draft before checking the project copy.`;
  }
  if (status.deployed === undefined) {
    const saved = status.saved ? "Config saved" : "Config not saved";
    const guidance = status.recoveryActions.includes("inspect-deploy-output")
      ? "Check the deployment output and installed files before saving again."
      : "Check the installed files before saving again.";
    return `${saved}. Deployment status unknown. ${guidance}`;
  }
  return undefined;
}

/** A recovered receipt describes the prior request, never the current draft or installation. */
export function previousSaveMessage(status: MapConfigSaveDeployStatus | null): string {
  if (!status || status.status === "uncertain") return "Save and deployment status unknown.";
  if (status.status === "running") return "Save and deployment still in progress.";
  if (status.status === "complete") return "Saved and deployed.";
  const incomplete = incompleteSaveMessage(status);
  if (incomplete) return incomplete;
  if (status.saved && status.deployed) {
    return status.safeFailureCategory === "cleanup"
      ? "Saved and deployed, but cleanup failed."
      : "Saved and deployed before the service stopped.";
  }
  const saved = status.saved ? "Saved" : "Not saved";
  const deployed = status.deployed ? "deployed" : "not deployed";
  return `${saved}, ${deployed}. ${saveDeployFailureMessage(status.safeFailureCategory)}`;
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
