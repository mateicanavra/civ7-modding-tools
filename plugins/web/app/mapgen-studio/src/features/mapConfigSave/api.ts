import { type DeepReadonly, serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { safe } from "@orpc/client";
import { orpcClient } from "../../lib/orpc";

/** Converts a display label to the stable lowercase identifier accepted by save requests. */
export function toConfigId(label: string): string {
  const id = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return id || `map-config-${Date.now()}`;
}

export type SaveSubmission = DeepReadonly<Parameters<typeof orpcClient.saveDeploy.start>[0]>;
export type StartingCopy = Extract<SaveSubmission, { intent: "current" }>["startingCopy"];

function payload(submission: SaveSubmission) {
  return { ...submission, canonicalConfig: serializeMapConfigEnvelope(submission.canonicalConfig) };
}

/** Submits canonical config persistence and deploy intent through the Studio operation API. */
export async function saveRepoBackedConfig(args: SaveSubmission) {
  return safe(orpcClient.saveDeploy.start(payload(args)));
}

/** Ask the daemon to match this immutable submission, never the current editor draft. */
export function readSaveStatus(args: SaveSubmission) {
  const { requestId, ...expected } = payload(args);
  return orpcClient.saveDeploy.status({ requestId, expected });
}
