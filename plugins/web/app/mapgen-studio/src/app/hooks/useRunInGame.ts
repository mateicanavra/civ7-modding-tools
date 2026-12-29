import { safe } from "@orpc/client";
import type { MapConfigEnvelope } from "@swooper/mapgen-config";
import type { WorldSettings } from "@swooper/mapgen-studio-ui/types";
import { type MutableRefObject, useCallback, useMemo, useRef } from "react";
import { getCiv7MapSizePreset } from "../../features/civ7Setup/mapSizes";
import {
  formatCiv7StudioSeedError,
  parseCiv7StudioSeed,
} from "../../features/civ7Setup/seedPolicy";
import {
  type Civ7StudioSetupConfig,
  normalizeStudioSetupConfig,
} from "../../features/civ7Setup/setupConfig";
import {
  admitCanonicalConfig,
  isPlainObject,
} from "../../features/configAuthoring/canonicalConfig";
import {
  type RunInGameCurrentRelation,
  relationForRunInGameOperation,
  serializeRunInGameInputs,
  snapshotRunInGameInputs,
} from "../../features/runInGame/clientState";
import { orpcClient } from "../../lib/orpc";
import type { AuthoringState } from "../../stores/authoringStore";
import type { RunState } from "../../stores/runStore";
import { mergeRunInGameOperation } from "../operationAdoption";
import type { UseLiveRuntimeResult } from "./useLiveRuntime";
import { useRunInGameTerminalToast } from "./useRunInGameTerminalToast";
import type { StudioOperations } from "./useStudioOperations";
import type { ToastFn } from "./useToast";

export type UseRunInGameArgs = {
  /** Current generation seed. */
  seed: string;
  /** Stable Civ7 game seed; map rerolls do not modify it. */
  gameSeed: string;
  /** Authoring world settings (map size / player count / resources). */
  worldSettings: WorldSettings;
  /** The sole complete config authoring value. */
  canonicalConfig: MapConfigEnvelope;
  /** Monotonic local revision used only to mark an admitted run as edited since launch. */
  authoringRevision: number;
  /** Current authoring setup config. */
  setupConfig: Civ7StudioSetupConfig;
  setSeed: AuthoringState["setSeed"];
  setGameSeed: AuthoringState["setGameSeed"];
  setSetupConfig: AuthoringState["setSetupConfig"];
  /** Live runtime status (from `useLiveRuntime`) — sync-back gating + suggestions. */
  liveRuntime: UseLiveRuntimeResult["liveRuntime"];
  /** Live runtime sync-back suggestion records (from `useLiveRuntime`). */
  liveRuntimeSuggestions: UseLiveRuntimeResult["liveRuntimeSuggestions"];
  /** Live run-in-game operation status (owned by `useStudioOperations`). */
  runInGameOperation: StudioOperations["runInGameOperation"];
  /** Setter for the run-in-game operation status (owned by `useStudioOperations`). */
  setRunInGameOperation: StudioOperations["setRunInGameOperation"];
  /** Synchronous busy flag for run-in-game (busy-gate). */
  runInGameRunning: StudioOperations["runInGameRunning"];
  /** Synchronous busy flag for save/deploy (busy-gate). */
  saveDeployRunning: StudioOperations["saveDeployRunning"];
  /** Synchronous busy flag for browser map generation (sync-back busy-gate). */
  browserRunning: boolean;
  /** Session-only run-in-game client snapshot (relation source). */
  runInGameSnapshot: RunState["runInGameSnapshot"];
  setRunInGameSnapshot: RunState["setRunInGameSnapshot"];
  /**
   * Host-owned toast-dedupe ref shared with operation recovery. Request IDs are
   * unique, so a new launch never resets a terminal notification already observed.
   */
  lastRunInGameToastRef: MutableRefObject<string | null>;
  /** Single-owner error-channel writer (from `useStudioOperations`). */
  setLocalError: StudioOperations["setLocalError"];
  toast: ToastFn;
};

export type UseRunInGameResult = {
  /** Current run-in-game relation (current/stale/unknown) consumed by the Game console. */
  runInGameCurrentRelation: RunInGameCurrentRelation;
  /** Launch handler for the current admitted config. */
  handleRunInGame: () => Promise<void>;
  /** Sync-back handler — applies only live map-seed, game-seed, and setup suggestions. */
  syncStudioFromLiveGame: () => void;
  /** Copies run-in-game diagnostics to the clipboard. */
  copyRunInGameDiagnostics: () => Promise<void>;
  /** Whether the current config prevents a Run in Game request. */
  isRunInGameBlocked: boolean;
};

type RunInGameLaunchDecision = Readonly<
  | { kind: "ready"; canonicalConfig: MapConfigEnvelope }
  | {
      kind: "blocked";
      message: string;
    }
>;

/** Coordinates Run in Game admission, operation state, and live-game sync-back. */
export function useRunInGame(args: UseRunInGameArgs): UseRunInGameResult {
  const {
    seed,
    gameSeed,
    worldSettings,
    canonicalConfig,
    authoringRevision,
    setupConfig,
    setSeed,
    setGameSeed,
    setSetupConfig,
    liveRuntime,
    liveRuntimeSuggestions,
    runInGameOperation,
    setRunInGameOperation,
    runInGameRunning,
    saveDeployRunning,
    browserRunning,
    runInGameSnapshot,
    setRunInGameSnapshot,
    lastRunInGameToastRef,
    setLocalError,
    toast,
  } = args;

  const runInGameLaunchDecision = useMemo<RunInGameLaunchDecision>(() => {
    const admitted = admitCanonicalConfig(canonicalConfig);
    if (admitted === undefined) {
      return { kind: "blocked", message: "Run in Game failed: config is invalid for this recipe." };
    }
    return { kind: "ready", canonicalConfig: admitted };
  }, [canonicalConfig]);

  const runInGameCurrentRelation = useMemo<RunInGameCurrentRelation>(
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

  const launchInFlightRef = useRef(false);

  const handleRunInGame = useCallback(async () => {
    // Busy gate must never be silent — a click that does nothing is
    // indistinguishable from a broken launch path.
    if (launchInFlightRef.current || runInGameRunning || saveDeployRunning) {
      toast(
        launchInFlightRef.current
          ? "Run in Game is still being admitted; wait for the request to settle."
          : runInGameRunning
            ? "Run in Game is already running — check the status chip in the Game bar."
            : "Save & Deploy is in progress; wait for it to finish before launching.",
        { variant: "info" }
      );
      return;
    }
    setLocalError(null);
    const seedPolicy = parseCiv7StudioSeed(seed);
    if (!seedPolicy.ok) {
      const message = formatCiv7StudioSeedError(seedPolicy);
      setLocalError(message);
      toast(message, { variant: "error" });
      return;
    }
    const gameSeedPolicy = parseCiv7StudioSeed(gameSeed);
    if (!gameSeedPolicy.ok) {
      const message = `Game ${formatCiv7StudioSeedError(gameSeedPolicy).toLowerCase()}`;
      setLocalError(message);
      toast(message, { variant: "error" });
      return;
    }
    if (runInGameLaunchDecision.kind === "blocked") {
      const message = runInGameLaunchDecision.message;
      setLocalError(message);
      toast(message, { variant: "error" });
      return;
    }
    let wire: Parameters<typeof orpcClient.runInGame.start>[0];
    let submitted: ReturnType<typeof snapshotRunInGameInputs>;
    try {
      submitted = snapshotRunInGameInputs({
        authoringRevision,
        canonicalConfig: runInGameLaunchDecision.canonicalConfig,
        seed,
        gameSeed,
        worldSettings: {
          mapSize: getCiv7MapSizePreset(worldSettings.mapSize).id,
          playerCount: worldSettings.playerCount,
          resources: worldSettings.resources,
        },
        setupConfig,
      });
      wire = serializeRunInGameInputs(submitted.launchEnvelope);
    } catch {
      const message = "Run in Game could not prepare the current settings.";
      setLocalError(message);
      toast(message, { variant: "error" });
      return;
    }

    launchInFlightRef.current = true;
    try {
      const result = await safe(orpcClient.runInGame.start(wire));
      if (!result.isSuccess) {
        let message = "Run in Game status unknown. Check the Game bar before starting another run.";
        // A mapped internal defect is not proof that the launch was refused.
        if (
          result.definedError?.data?.beforeWrite &&
          ["BAD_REQUEST", "CONFLICT", "SERVICE_UNAVAILABLE"].includes(result.definedError.code)
        ) {
          const reasons = {
            CONFLICT: "Another operation is in progress.",
            BAD_REQUEST: "Check the map and game settings.",
            SERVICE_UNAVAILABLE: "Game controls are unavailable.",
          };
          message = `Run in Game failed: ${reasons[result.definedError.code]}`;
        }
        toast(message, { variant: "error" });
        setLocalError(message);
        return;
      }
      const operation = result.data;
      setRunInGameOperation((current) => mergeRunInGameOperation(current, operation));
      setRunInGameSnapshot(Object.freeze({ ...submitted, requestId: operation.requestId }));
    } finally {
      launchInFlightRef.current = false;
    }
  }, [
    runInGameLaunchDecision,
    seed,
    gameSeed,
    runInGameRunning,
    saveDeployRunning,
    authoringRevision,
    setLocalError,
    setRunInGameSnapshot,
    setRunInGameOperation,
    setupConfig,
    toast,
    worldSettings,
    worldSettings.mapSize,
    worldSettings.playerCount,
    worldSettings.resources,
  ]);

  const syncStudioFromLiveGame = useCallback(() => {
    if (liveRuntime.status !== "ok") return;
    if (browserRunning || runInGameRunning || saveDeployRunning) {
      toast("Finish the current Studio operation before syncing from the live game.", {
        variant: "info",
      });
      return;
    }
    const currentSnapshotSuggestions = liveRuntimeSuggestions.filter(
      (record) =>
        record.applyPath === "visible-studio-control" &&
        record.sourceSnapshotId !== undefined &&
        record.sourceSnapshotId === liveRuntime.snapshotId
    );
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

    const provedSeedSuggestion = currentSnapshotSuggestions.find(
      (record) => record.affectedConfigPath === "seed"
    );
    const provedGameSeedSuggestion = currentSnapshotSuggestions.find(
      (record) => record.affectedConfigPath === "gameSeed"
    );
    const provedSetupSuggestion = currentSnapshotSuggestions.find(
      (record) => record.affectedConfigPath === "setupConfig"
    );
    const didApplySeed = provedSeedSuggestion
      ? applySuggestedSeed(provedSeedSuggestion.value, "Live runtime map", setSeed)
      : false;
    const didApplyGameSeed = provedGameSeedSuggestion
      ? applySuggestedSeed(provedGameSeedSuggestion.value, "Live runtime game", setGameSeed)
      : false;
    const didApplySetup = provedSetupSuggestion
      ? applySuggestedSetup(provedSetupSuggestion.value)
      : false;
    if (!didApplySeed && !didApplyGameSeed && !didApplySetup) {
      toast("Live game suggestions did not include an applicable Studio seed or setup change.", {
        variant: "error",
      });
      return;
    }
    toast("Live runtime suggestions applied to Studio.", { variant: "success" });
  }, [
    browserRunning,
    liveRuntime.snapshotId,
    liveRuntime.status,
    liveRuntimeSuggestions,
    runInGameRunning,
    saveDeployRunning,
    toast,
    setSeed,
    setGameSeed,
    setSetupConfig,
  ]);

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
    handleRunInGame,
    syncStudioFromLiveGame,
    copyRunInGameDiagnostics,
    isRunInGameBlocked: runInGameLaunchDecision.kind === "blocked",
  };
}
