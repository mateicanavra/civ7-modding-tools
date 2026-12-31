import type { MapConfigSaveDeployStatus } from "../features/mapConfigSave/status";
import { isSaveDeployTerminal } from "../features/mapConfigSave/status";
import type { RunInGameOperationStatus } from "../features/runInGame/status";
import type { StudioOperationsCurrent } from "../lib/orpc";

export interface StudioOperationAdoptionTargets {
  setRunInGameOperation(update: StudioOperationStateUpdate<RunInGameOperationStatus>): void;
  setSaveDeployOperation(update: StudioOperationStateUpdate<MapConfigSaveDeployStatus>): void;
  markRunInGameToastHandled(requestId: string): void;
}

export type StudioOperationStateUpdate<Operation> =
  Operation | null | ((current: Operation | null) => Operation | null);

/** Preserves a terminal result when an older start response or event arrives later. */
export function mergeRunInGameOperation(
  current: RunInGameOperationStatus | null,
  incoming: RunInGameOperationStatus
): RunInGameOperationStatus {
  if (current?.requestId === incoming.requestId && current.status !== "running") {
    // Another writer's running receipt may have been projected as uncertain.
    if (
      current.status === "uncertain" &&
      !current.settled &&
      current.diagnosticsId === incoming.diagnosticsId &&
      incoming.status !== "running" &&
      incoming.settled === true
    )
      return incoming;
    return current;
  }
  return incoming;
}

/** Preserves a terminal result when an older save/deploy status arrives later. */
export function mergeSaveDeployOperation(
  current: MapConfigSaveDeployStatus | null,
  incoming: MapConfigSaveDeployStatus
): MapConfigSaveDeployStatus {
  if (
    current?.requestId === incoming.requestId &&
    isSaveDeployTerminal(current) &&
    !isSaveDeployTerminal(incoming)
  ) {
    return current;
  }
  return incoming;
}

/** Replaces client operation state from one daemon snapshot without replaying handled run toasts. */
export function adoptStudioOperationsCurrent(
  current: StudioOperationsCurrent,
  targets: StudioOperationAdoptionTargets,
  options: Readonly<{
    currentRunInGameOperation?: RunInGameOperationStatus | null;
  }> = {}
): void {
  const runInGame = current.runInGame.active ?? current.runInGame.recent[0] ?? null;
  if (runInGame) {
    targets.setRunInGameOperation((local) => mergeRunInGameOperation(local, runInGame));
    // A new terminal for the active request still needs its first notification.
    if (
      runInGame.status !== "running" &&
      runInGame.requestId !== options.currentRunInGameOperation?.requestId
    ) {
      targets.markRunInGameToastHandled(runInGame.requestId);
    }
  } else {
    targets.setRunInGameOperation(null);
  }

  const saveDeploy = current.saveDeploy.active ?? current.saveDeploy.recent[0] ?? null;
  targets.setSaveDeployOperation(saveDeploy);
}

/** Reads and conditionally adopts current operations, suppressing results after cancellation. */
export async function readAndAdoptStudioOperationsCurrent(
  args: Readonly<{
    readCurrent(): Promise<StudioOperationsCurrent>;
    targets: StudioOperationAdoptionTargets;
    isCancelled?: () => boolean;
    getCurrentRunInGameOperation?: () => RunInGameOperationStatus | null;
    shouldAdopt?(current: StudioOperationsCurrent): boolean;
    onAdopted?(current: StudioOperationsCurrent): void;
    onError(message: string): void;
  }>
): Promise<void> {
  try {
    const current = await args.readCurrent();
    if (args.isCancelled?.()) return;
    if (args.shouldAdopt && !args.shouldAdopt(current)) return;
    adoptStudioOperationsCurrent(current, args.targets, {
      currentRunInGameOperation: args.getCurrentRunInGameOperation?.() ?? null,
    });
    args.onAdopted?.(current);
  } catch {
    if (args.isCancelled?.()) return;
    args.onError("Unable to read current Studio operations");
  }
}
