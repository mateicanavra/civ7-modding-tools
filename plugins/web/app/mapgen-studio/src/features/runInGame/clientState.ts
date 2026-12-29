import { runInGameWorldSettings, setupConfig } from "@civ7/studio-run-workspace/launch-envelope";
import {
  freezeSnapshot,
  type MapConfigEnvelope,
  serializeMapConfigEnvelope,
  snapshotMapConfigEnvelope,
} from "@swooper/mapgen-config";
import type { RunInGameRelation } from "@swooper/mapgen-studio-ui";
import type { WorldSettings } from "@swooper/mapgen-studio-ui/types";
import { Value } from "typebox/value";
import type { Civ7StudioSetupConfig } from "../civ7Setup/setupConfig";
import type { RunInGameOperationStatus } from "./status";

export type RunInGameClientSnapshot = Readonly<{
  requestId: string;
  authoringRevision: number;
  launchEnvelope: Readonly<{
    seed: string;
    gameSeed: string;
    worldSettings: Readonly<WorldSettings>;
    setupConfig: Civ7StudioSetupConfig;
    canonicalConfig: MapConfigEnvelope;
  }>;
}>;

export type RunInGameCurrentRelation = RunInGameRelation;

/** Capture once, before dispatch. Only the daemon can assign a request id. */
export function snapshotRunInGameInputs(args: {
  authoringRevision: number;
  seed: string;
  gameSeed: string;
  worldSettings: WorldSettings;
  setupConfig: Civ7StudioSetupConfig;
  canonicalConfig: MapConfigEnvelope;
}): Omit<RunInGameClientSnapshot, "requestId"> {
  const canonicalConfig = snapshotMapConfigEnvelope(args.canonicalConfig);
  if (canonicalConfig === undefined)
    throw new TypeError("Run in Game config must be portable JSON.");
  return freezeSnapshot({
    authoringRevision: args.authoringRevision,
    launchEnvelope: {
      seed: args.seed,
      gameSeed: args.gameSeed,
      worldSettings: structuredClone(args.worldSettings),
      setupConfig: structuredClone(args.setupConfig),
      canonicalConfig,
    },
  });
}

/** The wire request must not share mutable values with the submitted draft. */
export function serializeRunInGameInputs(launch: RunInGameClientSnapshot["launchEnvelope"]) {
  const setup: unknown = structuredClone(launch.setupConfig);
  const world: unknown = structuredClone(launch.worldSettings);
  Value.Assert(setupConfig, setup);
  Value.Assert(runInGameWorldSettings, world);
  return {
    seed: launch.seed,
    gameSeed: launch.gameSeed,
    setupConfig: setup,
    worldSettings: world,
    canonicalConfig: serializeMapConfigEnvelope(launch.canonicalConfig),
  };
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
