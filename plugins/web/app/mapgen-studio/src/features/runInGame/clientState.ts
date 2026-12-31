import type { RunInGameRelation } from "@civ7/mapgen-studio-ui";
import {
  type LaunchEnvelope,
  snapshotLaunchEnvelope,
} from "@civ7/studio-run-workspace/launch-envelope";
import type { RunInGameOperationStatus } from "./status";

export type RunInGameClientSnapshot = Readonly<{
  requestId: string;
  authoringRevision: number;
  launchEnvelope: LaunchEnvelope;
}>;

export type RunInGameCurrentRelation = RunInGameRelation;

/** The authoring revision is meaningful only within the submitting editor. */
export function snapshotRunInGameInputs({
  authoringRevision,
  ...launch
}: LaunchEnvelope & {
  authoringRevision: number;
}): Omit<RunInGameClientSnapshot, "requestId"> {
  return Object.freeze({ authoringRevision, launchEnvelope: snapshotLaunchEnvelope(launch) });
}

/** Classifies an incoming operation against the client's active request and authoring revision. */
export function relationForRunInGameOperation(args: {
  status?: RunInGameOperationStatus | null;
  snapshot?: RunInGameClientSnapshot | null;
  authoringRevision: number;
}): RunInGameCurrentRelation {
  if (!args.status || !args.snapshot || args.snapshot.requestId !== args.status.requestId) {
    return "unknown";
  }
  return args.snapshot.authoringRevision === args.authoringRevision ? "current" : "stale";
}
