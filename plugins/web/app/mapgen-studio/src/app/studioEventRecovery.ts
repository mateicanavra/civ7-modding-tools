import type { StudioOperationsCurrent } from "../lib/orpc";

export interface StudioDaemonIdentity {
  serverInstanceId: string;
  serverStartedAt: string;
}

export type StudioBusyGateSubject = "Run in Game" | "Autoplay" | "Game controls" | "World controls";

/** Never expose a transport exception or the daemon address in recovery UI. */
export const STUDIO_EVENT_STREAM_ERROR = "Studio event stream unavailable";

/** Extracts the daemon identity that scopes an operations-current snapshot. */
export function identityFromStudioOperationsCurrent(
  current: StudioOperationsCurrent
): StudioDaemonIdentity {
  return {
    serverInstanceId: current.serverInstanceId,
    serverStartedAt: current.serverStartedAt,
  };
}

/** Requires both instance identity and start time to match before state may be reconciled. */
export function sameStudioDaemonIdentity(
  left: StudioDaemonIdentity | null | undefined,
  right: StudioDaemonIdentity | null | undefined
): boolean {
  return Boolean(
    left &&
      right &&
      left.serverInstanceId === right.serverInstanceId &&
      left.serverStartedAt === right.serverStartedAt
  );
}

/** Refuses stale recovery state with a diagnostic when the daemon identity changed. */
export function formatStudioDaemonIdentityMismatch(
  expected: StudioDaemonIdentity,
  observed: StudioDaemonIdentity
): string | null {
  if (sameStudioDaemonIdentity(expected, observed)) return null;
  return `Studio daemon restarted while recovering operations; refused mismatched daemon state (${observed.serverInstanceId}).`;
}

/** Returns the first active-operation reason that pauses the requested Studio subject. */
export function studioBusyGateMessage(args: {
  subject: StudioBusyGateSubject;
  browserRunning?: boolean;
  runInGameRunning?: boolean;
  saveDeployRunning?: boolean;
}): string | null {
  const verb = args.subject === "Game controls" || args.subject === "World controls" ? "are" : "is";
  if (args.browserRunning) return `${args.subject} ${verb} paused while map generation is running.`;
  if (args.runInGameRunning) return `${args.subject} ${verb} paused while Run in Game is running.`;
  if (args.saveDeployRunning)
    return `${args.subject} ${verb} paused while Save & Deploy is running.`;
  return null;
}
