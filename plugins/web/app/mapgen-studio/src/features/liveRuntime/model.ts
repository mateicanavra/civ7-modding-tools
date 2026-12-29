import { CIV7_GAME_RANDOM_SEED_PARAMETER_DESCRIPTOR } from "@civ7/map-policy/setup";
import type { StudioLiveGameEvent } from "../../lib/orpc";
import type { Civ7SetupParameter, Civ7SetupSnapshot } from "../civ7Setup/api";
import { parseCiv7StudioSeed } from "../civ7Setup/seedPolicy";

export type LiveRuntimeStatusState = Readonly<
  StudioLiveGameEvent["state"] & { changeNotice?: string; reviewGeneration?: number }
>;

type Target = NonNullable<LiveRuntimeStatusState["observedTarget"]>;

/** Tell players whether the game view or connection changed so they know why autoplay needs a new review. */
export const changeLabels = {
  document: "Game view changed",
  connection: "Connection changed",
};

/** A changed connection invalidates a review even if the same game answers again. */
export function targetChange(
  previous: Target,
  next: Target
): keyof typeof changeLabels | undefined {
  if (previous.target.boot !== next.target.boot) return "document";
  if (
    previous.serverInstanceId !== next.serverInstanceId ||
    previous.target.realm !== next.target.realm ||
    previous.target.epoch !== next.target.epoch
  )
    return "connection";
  return undefined;
}

/** Keep the notice through repeated samples of the same turn. A gap breaks continuity. */
export function observeLiveGame(
  previous: LiveRuntimeStatusState,
  next: StudioLiveGameEvent["state"]
): LiveRuntimeStatusState {
  const before = previous.status === "ok" && previous.observedTarget;
  const after = next.status === "ok" && next.observedTarget;
  const change = before && after ? targetChange(before, after) : undefined;
  const changeNotice = change
    ? changeLabels[change]
    : before && after && previous.turn === next.turn
      ? previous.changeNotice
      : undefined;
  // React can commit several frames at once. Remember a break in eligibility
  // even when the final frame shows the original inactive game again.
  let reviewGeneration = previous.reviewGeneration ?? 0;
  if (
    before &&
    previous.autoplayActive === false &&
    (!after || change || next.autoplayActive !== false)
  )
    reviewGeneration++;
  return reviewGeneration || changeNotice ? { ...next, changeNotice, reviewGeneration } : next;
}

type LiveRuntimeSuggestionRecordBase = Readonly<{
  id: string;
  sourceSnapshotId: string;
  createdAt: string;
  confidence: "observed-runtime" | "proved-studio-run";
  applyPath: "visible-studio-control";
}>;

/** One typed Studio-authoring change supported by exact live-runtime evidence. */
export type LiveRuntimeSuggestionRecord = Readonly<
  | (LiveRuntimeSuggestionRecordBase & {
      affectedConfigPath: "seed" | "gameSeed";
      value: string;
    })
  | (LiveRuntimeSuggestionRecordBase & {
      affectedConfigPath: "setupConfig";
      value: unknown;
    })
>;

/** Fingerprints the live evidence that can change a setup refresh result. */
export function buildLiveRuntimeSetupRequestKey(status: LiveRuntimeStatusState): string {
  return JSON.stringify([
    status.snapshotId,
    status.snapshotHash,
    status.turn,
    status.seed,
    status.gameHash,
    status.status,
  ]);
}

/** Admits a setup refresh only while its evidence key remains current and unaborted. */
export function shouldCommitLiveRuntimeSetup(args: {
  activeRequestKey: string | null;
  resultRequestKey: string;
  aborted?: boolean;
}): boolean {
  return !args.aborted && args.activeRequestKey === args.resultRequestKey;
}

/** Emits visible-control suggestions only for runtime values backed by the supplied evidence. */
export function buildLiveRuntimeSuggestionRecords(args: {
  sourceSnapshotId: string;
  seed?: number;
  gameSeed?: number;
  setupConfig?: unknown;
  provedStudioRun?: boolean;
  now?: () => Date;
}): ReadonlyArray<LiveRuntimeSuggestionRecord> {
  const createdAt = (args.now ?? (() => new Date()))().toISOString();
  const confidence = args.provedStudioRun ? "proved-studio-run" : "observed-runtime";
  const prefix = args.sourceSnapshotId;
  const records: LiveRuntimeSuggestionRecord[] = [];
  if (args.seed !== undefined) {
    records.push({
      id: `${prefix}:seed`,
      sourceSnapshotId: args.sourceSnapshotId,
      createdAt,
      confidence,
      affectedConfigPath: "seed",
      value: String(args.seed),
      applyPath: "visible-studio-control",
    });
  }
  if (args.gameSeed !== undefined) {
    records.push({
      id: `${prefix}:gameSeed`,
      sourceSnapshotId: args.sourceSnapshotId,
      createdAt,
      confidence,
      affectedConfigPath: "gameSeed",
      value: String(args.gameSeed),
      applyPath: "visible-studio-control",
    });
  }
  if (args.setupConfig !== undefined && args.setupConfig !== null) {
    records.push({
      id: `${prefix}:setupConfig`,
      sourceSnapshotId: args.sourceSnapshotId,
      createdAt,
      confidence,
      affectedConfigPath: "setupConfig",
      value: args.setupConfig,
      applyPath: "visible-studio-control",
    });
  }
  return records;
}

/**
 * Selects an observed Civ7 lifecycle game seed without treating authorability as evidence quality.
 * Hidden or read-only parameters remain valid observations; absent, destroyed, refused, and
 * malformed values do not become Studio suggestions.
 */
export function selectLiveRuntimeGameSeed(snapshot: Civ7SetupSnapshot): number | undefined {
  const parameter = snapshot.parameters.find(
    ({ id }) => id === CIV7_GAME_RANDOM_SEED_PARAMETER_DESCRIPTOR.parameterId
  );
  if (!parameter || !isAvailableLiveObservation(parameter)) return undefined;
  const parsed = parseCiv7StudioSeed(parameter.value);
  return parsed.ok ? parsed.value : undefined;
}

function isAvailableLiveObservation(parameter: Civ7SetupParameter): boolean {
  const { invalidReason } = parameter;
  return (
    parameter.exists === true &&
    parameter.destroyed !== true &&
    (invalidReason === undefined ||
      invalidReason === null ||
      invalidReason === 0 ||
      invalidReason === "")
  );
}
