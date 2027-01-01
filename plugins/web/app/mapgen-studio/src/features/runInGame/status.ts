import type { GameConsoleProps } from "@civ7/mapgen-studio-ui";
import type { StudioOutputs } from "../../lib/orpc";

export type RunInGameOperationStatus = StudioOutputs["runInGame"]["start"];

/** A shared receipt can belong to another caller. Only its own host result describes Start. */
export function describeRunHost(receipt: RunInGameOperationStatus) {
  switch (receipt.host) {
    case "returned-true":
      return "The game acknowledged Start. The loaded map is unverified.";
    case "returned-false":
      return "The game declined the start.";
    case "unknown":
      return "The game may have started.";
    case "withheld":
      // A projected writer can still be working with its initial placeholders.
      return receipt.status !== "running" && receipt.settled
        ? "The game start was withheld."
        : undefined;
  }
}

/** Keep an actual service warning visible alongside positive dispatch evidence. */
export function describeRunWarning(receipt: RunInGameOperationStatus) {
  if (receipt.host !== "returned-true" || receipt.status !== "uncertain") return;
  switch (receipt.safeFailureCategory) {
    case "attribution":
      return;
    case "cleanup":
      return "Operation cleanup could not be confirmed. Check the operation details.";
    case "runtime-observation":
      return "Studio could not read the game after Start.";
    case "ownership":
      return "Studio lost track of the operation. Check its status before continuing.";
    default:
      return `Check the operation details (${receipt.safeFailureCategory}).`;
  }
}

/** A lost Host reply is distinct from an unfinished operation or a cleanup failure. */
export function settledHostUnknown(receipt: RunInGameOperationStatus) {
  return (
    receipt.status === "uncertain" &&
    receipt.settled === true &&
    receipt.safeFailureCategory === "runtime-control" &&
    receipt.host === "unknown"
  );
}

/** Pass through the advertised retry choice, never unrelated recovery actions or private evidence. */
export function runDisplay(
  status: RunInGameOperationStatus | null
): GameConsoleProps["runInGameStatus"] {
  if (!status) return null;
  const hostMessage = describeRunHost(status);
  return {
    phase: status.phase,
    ...(settledHostUnknown(status) && { settledHostUnknown: true }),
    ...(hostMessage && { hostMessage }),
    requestId: status.requestId,
    diagnosticsId: status.diagnosticsId,
    canRetry: status.status === "failed" && status.recoveryActions.includes("retry-run"),
    ...("safeFailureCategory" in status ? { safeFailureCategory: status.safeFailureCategory } : {}),
  };
}
