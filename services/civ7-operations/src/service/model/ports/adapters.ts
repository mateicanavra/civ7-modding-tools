import type { MapConfigEnvelope, MapConfigId } from "@civ7/mapgen-config";
import type {
  RunCorrelation,
  StudioRunGenerationManifestInput,
  StudioRunGenerationManifestReference,
} from "@civ7/studio-run-workspace";
import type { RunInGameExactAuthorshipEvidence } from "@civ7/studio-run-workspace/authorship-evidence";
import type {
  LaunchEnvelope,
  PreHostSetup,
  SetupIssue,
} from "@civ7/studio-run-workspace/launch-envelope";
import type { RunInGameMaterializationStatus } from "@civ7/studio-run-workspace/materialization-evidence";

import type {
  ExitRequest,
  GameOutcome,
  InstallationCheck,
  InstallationObservation,
  InstalledStartInput,
  InstalledStartOutcome,
  StartRefusal,
  StartRequest,
} from "../dto/index.js";

// The daemon selects these opaque identities. Source scopes map recovery only.
// Switching source never grants another writer on the same installation or game.
type Target = Readonly<{ game: string; installation?: string; source?: string }>;
export type OperationKey = Readonly<{
  kind:
    | "run-in-game"
    | "save-deploy"
    | "autoplay"
    | "restart"
    | "start"
    | "exit"
    | "begin"
    | "returnToMenu"
    | "mod-deploy";
  requestId: string;
}>;
type Revision = Readonly<{ recipe: string; configId: MapConfigId; sourceSha256: string }>;
type PreparedSource = Revision & {
  write(): Promise<"written" | "exists" | "source-conflict">;
  rollback(): Promise<{ restored?: boolean; deleted?: boolean }>;
};
export interface MapRealization {
  prepareSource(
    input: { canonicalConfig: MapConfigEnvelope } & (
      | { intent: "create" }
      | { intent: "current"; startingCopy: Readonly<{ digest: string; mustExist: boolean }> }
    )
  ): Promise<PreparedSource>;
  deployStable(revision: Revision): Promise<{ deployed: true }>;
  /** Check the installed Controller and its draft registration under the bound installation lease. */
  checkDraftRegistration(launchEnvelope: LaunchEnvelope): Promise<"missing" | "mismatch" | "ready">;
  writeManifest(
    input: StudioRunGenerationManifestInput,
    signal: AbortSignal
  ): Promise<StudioRunGenerationManifestReference>;
  generate(
    manifest: StudioRunGenerationManifestReference,
    signal: AbortSignal
  ): Promise<GeneratedRun>;
  // Report possible replacement before asynchronous readback, even if verification fails.
  deployTemporary(
    generated: GeneratedRun,
    signal: AbortSignal,
    onPromotion?: () => void
  ): Promise<InstalledRun>;
}
export type GeneratedRun = Readonly<{
  correlation: RunCorrelation;
  generatedModRoot: string; // Opaque host location passed back only to the deployment adapter.
  /** SHA-256 of the single draft script. The Controller UI is never part of generation. */
  generatedModDigest: string;
  generatedModFileCount: number;
  cleanup(): Promise<void>;
}>;
export type InstalledRun = Readonly<{
  correlation: RunCorrelation;
  deployedModId: string;
  deployedModDigest: string;
  materialization: RunInGameMaterializationStatus;
}>;
type SetupRequest = Readonly<{
  launchEnvelope: LaunchEnvelope;
  correlation: RunCorrelation;
  desiredScript: string;
  report?: (sample: { setupIssue: SetupIssue } | { preHostSetup: PreHostSetup }) => void;
}>;

// The daemon owns the game writer through drain. The service serializes operations.
// Delivery excludes competing installers. Installation and release share that claim.
type MapSelection = Pick<InstalledStartInput, "modId" | "mapId">;
type InstalledMap = { modId: string; mapScript: string; inventoryDigest: string };
type InstalledStart = {
  read(selection: MapSelection): Promise<InstalledMap | null>;
  prepare(
    input: InstalledStartInput,
    mapScript: string
  ): Promise<
    StartRequest["expectedTarget"]["target"] | Pick<StartRefusal, "kind" | "reason"> | null
  >;
  bind(
    request: StartRequest,
    mapScript: string,
    verify: () => Promise<boolean>
  ): Promise<{
    apply?(): Promise<{ setupWrites: InstalledStartOutcome["setupWrites"]; ready: boolean }>;
    hostStart(): Promise<InstalledStartOutcome["host"]>;
  } | null>;
};
export type InstallationLease = {
  readInstalledMap?(selection: MapSelection): Promise<InstalledMap | null>;
  readonly realization: MapRealization;
  release(): Promise<void>;
};
export type TargetLease = {
  readonly acquired: true;
  // Absent for game-only work. A map writer binds once after checking durable history.
  // A null result means the installer is busy. Reject unavailable access.
  readonly tryBindInstallation: (() => InstallationLease | null) | null;
  release(): Promise<void>;
};
type TargetOwnership = {
  tryAcquire(
    target: Target,
    key: OperationKey
  ): Promise<{ acquired: false; owner?: OperationKey } | TargetLease>;
};

// The host stores opaque service JSON. Key filenames must safely encode both fields.
// Each write supplies a fresh revision token, even on reuse of a removed key.
export type StoredOperation = Readonly<{
  key: OperationKey;
  revision: string;
  content: string;
}>;
type OperationRecords = {
  // Only absence returns null. Reject unreadable or malformed storage, including on list.
  read(key: OperationKey): Promise<StoredOperation | null>;
  list(): Promise<readonly StoredOperation[]>;
  // Atomic across writers. Null requires absence. False means conflict only.
  write(record: StoredOperation, expectedRevision: string | null): Promise<boolean>;
  remove(key: OperationKey, expectedRevision: string): Promise<boolean>;
};

type Complete = Extract<RunInGameExactAuthorshipEvidence, { status: "complete" }>;
type ObservedSetup = Complete["civSetup"] & {
  // rowCount is the raw total. In the same sample, count effective Maps.File
  // rows exactly equal to the selected mapScript before deduplication.
  // Null means unavailable. This observation cannot authorize a launch.
  readonly matchingRowCount: number | null;
};

export interface RunObservation {
  // Pin the current editable single-player shell and check its modules and
  // eligible File before producing any files. Recheck the target at each effect.
  // Omit apply only for an already verified setup. It must never schedule host.
  prepare(request: SetupRequest): Promise<{
    apply?(
      installation: InstalledRun
    ): Promise<
      | { setupWrites: "observed"; ready: boolean }
      | { setupWrites: "none" | "possible"; ready: false }
    >;
    // Recheck the effective setup and ordered roster in this same guarded call.
    hostStart(
      installation: InstalledRun
    ): Promise<"withheld" | "returned-true" | "returned-false" | "unknown">;
    // Optional post-dispatch samples. A shell-only adapter has no world evidence.
    readSetup?(): Promise<ObservedSetup | null>;
    readRuntime?(): Promise<Complete["runtime"] | null>;
    readFreshLog?(): Promise<Complete["log"] | null>;
  }>;
}
export type PlayPermission = "read" | "autoplay" | "restart" | "begin" | "returnToMenu";

export type OperationsAdapters = Readonly<{
  target: Target;
  identity: { serverInstanceId: string; serverStartedAt: string };
  // Captured once per service. Membership alone grants no Play permissions.
  allowedActors: readonly {
    actor: string;
    playPermissions?: readonly PlayPermission[];
    canExit?: boolean;
  }[];
  supportsDraft(input: LaunchEnvelope): boolean;
  /** Register once during service construction with the selected host's stop hook. */
  onShutdown?(drain: () => Promise<void>): void;
  ownership: TargetOwnership;
  // Bound independently of the writer lease. Null when no installation was selected.
  checkInstallation:
    | ((copy: InstallationCheck) => Promise<InstallationObservation["result"]>)
    | null;
  records: OperationRecords;
  // Capture the caller before the first asynchronous installation read.
  installedStart?: { forAttempt(): InstalledStart };
  // Null until the host has qualified shell control and loaded-game observations.
  // Bind the caller synchronously. Only the admitted writer may prepare the shell.
  observation: { forAttempt(): RunObservation } | null;
  exitToDesktop?: {
    observeShell(requestId: string): Promise<ExitRequest["expectedTarget"]["target"] | null>;
    request(
      requestId: string,
      target: ExitRequest["expectedTarget"]["target"]
    ): Promise<GameOutcome["dispatch"]>;
  };
  observePlayer(action?: { action: "begin" | "returnToMenu"; requestId: string }): Promise<{
    playerId: number;
    target: { realm: "game" | "shell"; boot: string; epoch: number };
    turn?: number;
  } | null>;
  // Invalidate the caller's view. Only the service supplies authoritative receipts.
  publish(event: { type: "operation"; key: OperationKey; observedAt: string }): void;
}>;
