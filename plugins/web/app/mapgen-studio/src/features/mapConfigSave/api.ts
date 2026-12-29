import { safe } from "@orpc/client";
import { type MapConfigEnvelope, serializeMapConfigEnvelope } from "@swooper/mapgen-config";
import { orpcClient, type StudioOperationsCurrent } from "../../lib/orpc";

/** Converts a display label to the stable lowercase identifier accepted by save requests. */
export function toConfigId(label: string): string {
  const id = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return id || `map-config-${Date.now()}`;
}

export type SaveSubmission = {
  requestId: string;
  origin: Pick<StudioOperationsCurrent, "serverInstanceId" | "serverStartedAt">;
  intent: Parameters<typeof orpcClient.saveDeploy.start>[0]["intent"];
  canonicalConfig: MapConfigEnvelope;
};

function payload({ origin, intent, canonicalConfig }: SaveSubmission) {
  return { origin, intent, canonicalConfig: serializeMapConfigEnvelope(canonicalConfig) };
}

/** Submits canonical config persistence and deploy intent through the Studio operation API. */
export async function saveRepoBackedConfig(args: SaveSubmission) {
  return safe(orpcClient.saveDeploy.start({ requestId: args.requestId, ...payload(args) }));
}

/** Ask the daemon to match this immutable submission, never the current editor draft. */
export function readSaveStatus(args: SaveSubmission) {
  return orpcClient.saveDeploy.status({ requestId: args.requestId, expected: payload(args) });
}
