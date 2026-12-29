import { type Dispatch, type SetStateAction, useCallback, useState } from "react";
import type { MapConfigSaveDeployStatus } from "../../features/mapConfigSave/status";
import type { RunInGameOperationStatus } from "../../features/runInGame/status";

export type StudioOperations = Readonly<{
  // Operation state — the DECLARATIONS live here; domain hooks own the LOGIC
  // (handlers/effects/fingerprints) and receive these value+setter pairs.
  runInGameOperation: RunInGameOperationStatus | null;
  setRunInGameOperation: Dispatch<SetStateAction<RunInGameOperationStatus | null>>;
  saveDeployOperation: MapConfigSaveDeployStatus | null;
  setSaveDeployOperation: Dispatch<SetStateAction<MapConfigSaveDeployStatus | null>>;
  pendingSaveId: string | null;
  setPendingSaveId: Dispatch<SetStateAction<string | null>>;
  // Error channel — single owner. All writers (viz onError, browser run, run-in-
  // game and the studio event/recovery loop) surface
  // through this one `setLocalError`; `clearLocalErrorIfCurrent` is the
  // identity-guarded clear used by the event stream.
  localError: string | null;
  setLocalError: Dispatch<SetStateAction<string | null>>;
  clearLocalErrorIfCurrent: (message: string) => void;
  // A local submission blocks controls but is not a daemon operation.
  runInGameRunning: boolean;
  saveDeployRunning: boolean;
}>;

/**
 * `useStudioOperations` — the coordination layer the host calls FIRST (before
 * `useViewportLayout`/`useBrowserRun`/`useVizSelection`). It owns the operation
 * state and error channel that several downstream hooks must share, and it
 * resolves the init-order paradox: the busy booleans the auto-run trio reads
 * (`runInGameRunning`/`saveDeployRunning`) are produced HERE and threaded
 * downward, never republished, so they are correct from the first render.
 *
 * Deliberately effect-free. The busy booleans are plain render-scope `const`s,
 * so they flip in the SAME render the operation status changes — there is no
 * `useState`+`useEffect` republish (which would lag one render and let a second
 * operation race through the busy gate). For the same reason `error`/`status`
 * are NOT derived here: they additionally depend on `browserRunner.state`
 * (owned by `useBrowserRun`), so the host completes that composite after both
 * hooks have run; pulling it in would reintroduce a `browserRunner` ordering
 * dependency this layer exists to avoid.
 */
export function useStudioOperations(): StudioOperations {
  const [runInGameOperation, setRunInGameOperation] = useState<RunInGameOperationStatus | null>(
    null
  );
  const [saveDeployOperation, setSaveDeployOperation] = useState<MapConfigSaveDeployStatus | null>(
    null
  );
  const [pendingSaveId, setPendingSaveId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const clearLocalErrorIfCurrent = useCallback((message: string) => {
    setLocalError((current) => (current === message ? null : current));
  }, []);

  // Synchronous busy derivation — plain consts, default `false` on render 1.
  const saveDeployRunning = pendingSaveId !== null || saveDeployOperation?.status === "running";
  const runInGameRunning = runInGameOperation?.status === "running";

  return {
    runInGameOperation,
    setRunInGameOperation,
    saveDeployOperation,
    setSaveDeployOperation,
    pendingSaveId,
    setPendingSaveId,
    localError,
    setLocalError,
    clearLocalErrorIfCurrent,
    runInGameRunning,
    saveDeployRunning,
  };
}
