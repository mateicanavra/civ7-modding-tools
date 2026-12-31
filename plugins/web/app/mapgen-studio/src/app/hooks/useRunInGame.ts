import { safe } from "@orpc/client";
import { type MutableRefObject, useCallback, useMemo } from "react";
import {
  formatCiv7StudioSeedError,
  parseCiv7StudioSeed,
} from "../../features/civ7Setup/seedPolicy";
import { normalizeStudioSetupConfig } from "../../features/civ7Setup/setupConfig";
import { isPlainObject } from "../../features/configAuthoring/canonicalConfig";
import { relationForRunInGameOperation } from "../../features/runInGame/clientState";
import { orpcClient } from "../../lib/orpc";
import type { AuthoringState } from "../../stores/authoringStore";
import type { RunState } from "../../stores/runStore";
import { useLatestRef } from "./useLatestRef";
import type { UseLiveRuntimeResult } from "./useLiveRuntime";
import { useRunInGameTerminalToast } from "./useRunInGameTerminalToast";
import type { StudioOperations } from "./useStudioOperations";
import type { ToastFn } from "./useToast";

export type RunContext = {
  authoringRevision: number;
  runInGameRunning: StudioOperations["runInGameRunning"];
  saveDeployRunning: StudioOperations["saveDeployRunning"];
  toast: ToastFn;
};

export type UseRunInGameArgs = RunContext & {
  setSeed: AuthoringState["setSeed"];
  setGameSeed: AuthoringState["setGameSeed"];
  setSetupConfig: AuthoringState["setSetupConfig"];
  /** Live runtime status (from `useLiveRuntime`) — sync-back gating + suggestions. */
  liveRuntime: UseLiveRuntimeResult["liveRuntime"];
  /** Live runtime sync-back suggestion records (from `useLiveRuntime`). */
  liveRuntimeSuggestions: UseLiveRuntimeResult["liveRuntimeSuggestions"];
  /** Live run-in-game operation status (owned by `useStudioOperations`). */
  runInGameOperation: StudioOperations["runInGameOperation"];
  /** Synchronous busy flag for browser map generation (sync-back busy-gate). */
  browserRunning: boolean;
  /** Session-only run-in-game client snapshot (relation source). */
  runInGameSnapshot: RunState["runInGameSnapshot"];
  /**
   * Host-owned toast-dedupe ref shared with operation recovery. Request IDs are
   * unique, so a new launch never resets a terminal notification already observed.
   */
  lastRunInGameToastRef: MutableRefObject<string | null>;
};

/** Display retained operations and apply explicitly selected live suggestions. */
export function useRunInGame({
  authoringRevision,
  setSeed,
  setGameSeed,
  setSetupConfig,
  liveRuntime,
  liveRuntimeSuggestions,
  runInGameOperation,
  runInGameRunning,
  saveDeployRunning,
  browserRunning,
  runInGameSnapshot,
  lastRunInGameToastRef,
  toast,
}: UseRunInGameArgs) {
  const runInGameCurrentRelation = useMemo(
    () =>
      relationForRunInGameOperation({
        status: runInGameOperation,
        snapshot: runInGameSnapshot,
        authoringRevision,
      }),
    [authoringRevision, runInGameOperation, runInGameSnapshot]
  );

  useRunInGameTerminalToast({
    runInGameOperation,
    lastRunInGameToastRef,
    toast,
  });

  // A suggestion belongs to one observation. It says nothing about which Run loaded.
  const currentSnapshotSuggestions = useMemo(() => {
    const { snapshotId, snapshotStatus, status } = liveRuntime;
    if (status !== "ok" || !snapshotId || (snapshotStatus && snapshotStatus !== "ok")) return [];
    return liveRuntimeSuggestions.filter(
      (record) =>
        record.applyPath === "visible-studio-control" && record.sourceSnapshotId === snapshotId
    );
  }, [liveRuntime, liveRuntimeSuggestions]);
  const latestSync = useLatestRef({
    suggestions: currentSnapshotSuggestions,
    busy: browserRunning || runInGameRunning || saveDeployRunning,
  });

  const syncStudioFromLiveGame = useCallback(() => {
    if (latestSync.current.suggestions !== currentSnapshotSuggestions) return;
    if (latestSync.current.busy) {
      toast("Finish the current Studio operation before syncing from the live game.", {
        variant: "info",
      });
      return;
    }
    const applySuggestedSeed = (
      value: unknown,
      source: string,
      apply: AuthoringState["setSeed"]
    ): boolean => {
      const parsedSeed = parseCiv7StudioSeed(value);
      if (!parsedSeed.ok) {
        toast(`${source} seed ignored: ${formatCiv7StudioSeedError(parsedSeed)}`, {
          variant: "info",
        });
        return false;
      }
      apply(String(parsedSeed.value));
      return true;
    };
    const applySuggestedSetup = (value: unknown): boolean => {
      if (!isPlainObject(value)) return false;
      setSetupConfig(normalizeStudioSetupConfig(value));
      return true;
    };

    const seedSuggestion = currentSnapshotSuggestions.find(
      (record) => record.affectedConfigPath === "seed"
    );
    const gameSeedSuggestion = currentSnapshotSuggestions.find(
      (record) => record.affectedConfigPath === "gameSeed"
    );
    const setupSuggestion = currentSnapshotSuggestions.find(
      (record) => record.affectedConfigPath === "setupConfig"
    );
    const didApplySeed = seedSuggestion
      ? applySuggestedSeed(seedSuggestion.value, "Live runtime map", setSeed)
      : false;
    const didApplyGameSeed = gameSeedSuggestion
      ? applySuggestedSeed(gameSeedSuggestion.value, "Live runtime game", setGameSeed)
      : false;
    const didApplySetup = setupSuggestion ? applySuggestedSetup(setupSuggestion.value) : false;
    if (!didApplySeed && !didApplyGameSeed && !didApplySetup) {
      toast("Live game suggestions did not include an applicable Studio seed or setup change.", {
        variant: "error",
      });
      return;
    }
    toast("Live runtime suggestions applied to Studio.", { variant: "success" });
  }, [currentSnapshotSuggestions, latestSync, toast, setSeed, setGameSeed, setSetupConfig]);

  const copyRunInGameDiagnostics = useCallback(async () => {
    if (!runInGameOperation) return;
    if (runInGameOperation.diagnosticsId === undefined) {
      toast("Run in Game diagnostics are not available yet", { variant: "info" });
      return;
    }
    const { data } = await safe(
      orpcClient.runInGame.diagnostics({ diagnosticsId: runInGameOperation.diagnosticsId })
    );
    if (
      !data?.ok ||
      data.diagnostics.requestId !== runInGameOperation.requestId ||
      data.diagnostics.diagnosticsId !== runInGameOperation.diagnosticsId ||
      data.diagnostics.sections.operation.requestId !== runInGameOperation.requestId ||
      data.diagnostics.sections.operation.diagnosticsId !== runInGameOperation.diagnosticsId
    ) {
      toast(
        data && !data.ok && data.reason === "not-found"
          ? "Run in Game diagnostics were not found."
          : "Run in Game diagnostics are unavailable.",
        { variant: "error" }
      );
      return;
    }
    try {
      // Keep an explicit clipboard allowlist, even if the service adds private evidence.
      const { operation, dispatch } = data.diagnostics.sections;
      const { requestId, diagnosticsId, phase, status } = operation;
      await navigator.clipboard.writeText(
        JSON.stringify(
          {
            requestId,
            diagnosticsId,
            phase,
            status,
            dispatch,
            ...("safeFailureCategory" in operation
              ? { safeFailureCategory: operation.safeFailureCategory }
              : {}),
          },
          null,
          2
        )
      );
      toast("Run in Game diagnostics copied", { variant: "info" });
    } catch {
      toast("Could not copy Run in Game diagnostics.", { variant: "error" });
    }
  }, [runInGameOperation, toast]);

  return {
    runInGameCurrentRelation,
    syncStudioFromLiveGame: currentSnapshotSuggestions.length ? syncStudioFromLiveGame : undefined,
    copyRunInGameDiagnostics,
  };
}
