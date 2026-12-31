import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { capturePinnedSelection } from "../../features/browserRunner/retention";
import type {
  BrowserRunnerActions,
  UseBrowserRunnerResult,
} from "../../features/browserRunner/useBrowserRunner";
import { getCiv7MapSizePreset } from "../../features/civ7Setup/mapSizes";
import {
  formatCiv7StudioSeedError,
  parseCiv7StudioSeed,
  randomCiv7StudioSeed,
} from "../../features/civ7Setup/seedPolicy";
import { admitCanonicalConfig } from "../../features/configAuthoring/canonicalConfig";
import {
  type BrowserRunSnapshot,
  buildBrowserRunSnapshot,
} from "../../features/runInGame/liveSource";
import type { UseVizStateResult } from "../../features/viz/useVizState";
import { useAuthoringStore } from "../../stores/authoringStore";
import { useRunStore } from "../../stores/runStore";
import type { ToastFn } from "./useToast";

/**
 * The viz capabilities `startBrowserRun` reaches into when it kicks off a run:
 * the pinned-selection read + the stream/selection reset. Narrowed to exactly
 * these members so `useBrowserRun` depends on the viz *surface* it uses, not the
 * full `useVizState` result (the host passes the whole `viz` handle in).
 */
type BrowserRunVizHandle = Pick<
  UseVizStateResult,
  | "selectedStepId"
  | "selectedLayerKey"
  | "clearStream"
  | "setSelectedStepId"
  | "setSelectedLayerKey"
>;

export type UseBrowserRunArgs = {
  /** `browserRunner.actions` — the worker-run command surface (start/cancel/clearError). */
  runnerActions: BrowserRunnerActions;
  browserStatus: UseBrowserRunnerResult["state"]["status"];
  /** The host-owned viz handle (slice 2.7); only the run-relevant members are used. */
  viz: BrowserRunVizHandle;
  /** Threaded busy flags from `useStudioOperations` (slice 2.4) — received, never re-derived. */
  runInGameRunning: boolean;
  saveDeployRunning: boolean;
  toast: ToastFn;
  /** The single-owner error channel setter from `useStudioOperations`. */
  setLocalError: (message: string | null) => void;
};

export type UseBrowserRun = {
  reroll: () => void;
  triggerRun: () => void;
  isDirty: boolean;
  completedRun: BrowserRunSnapshot | null;
  autoRunEnabled: boolean;
  setAutoRunEnabled: Dispatch<SetStateAction<boolean>>;
};

/**
 * `useBrowserRun` — the browser-run command + auto-run orchestration surface.
 *
 * It owns `startBrowserRun` (the imperative run entry point), the three-effect
 * auto-run debounce state machine, the `reroll`/`triggerRun` user actions, and
 * the `isDirty` signal. Authoring/run-store values are read directly from their
 * stores here (same selectors the host used); only genuinely cross-cutting
 * values cross the boundary as args — the runner actions + status
 * (the host instantiates `browserRunner` BEFORE `viz`, since viz reads
 * `browserRunning`, so the runner instance + its `vizIngestRef` event-sink wiring
 * stay in host render scope), the viz handle, the threaded busy flags, `toast`,
 * and the error-channel setter.
 *
 * The auto-run trio is atomic (Tier-A): the three effects communicate only
 * through `autoRunTimerRef`/`autoRunPendingRef`, invisible to React's deps, so
 * they MUST stay co-located in source order — splitting them would orphan a
 * ref-writer from its ref-reader and silently break the defer/flush handshake
 * (and leak the debounce timer past a disable; see BR-13).
 */
export function useBrowserRun({
  runnerActions,
  browserStatus,
  viz,
  runInGameRunning,
  saveDeployRunning,
  toast,
  setLocalError,
}: UseBrowserRunArgs): UseBrowserRun {
  const browserRunning = browserStatus === "running";
  const setSeed = useAuthoringStore((s) => s.setSeed);
  const authoringRevision = useAuthoringStore((s) => s.authoringRevision);
  const lastRunSnapshot = useRunStore((s) => s.lastRunSnapshot);
  const setLastRunSnapshot = useRunStore((s) => s.setLastRunSnapshot);

  const [autoRunEnabled, setAutoRunEnabled] = useState(false);
  // Clear and Undo invalidate the preview without requesting one, even for queued edits.
  const manualPreview = useAuthoringStore((s) => s.manualPreviewRevision === s.authoringRevision);
  const autoRunActive = autoRunEnabled && !manualPreview;
  // BR-13 invariant: the debounce timer ref MUST stay co-located with both the
  // schedule-arm (E2) and the disable-arm (E1) effects below. If a future refactor
  // moves E1 to a different hook from this ref, a disable mid-debounce leaks the
  // timer and fires a phantom run. Keep all three in this one hook.
  const autoRunTimerRef = useRef<number | null>(null);
  const autoRunPendingRef = useRef(false);

  const startBrowserRun = useCallback(() => {
    // A queued callback can outlive its render. Read the revision and all inputs together.
    const {
      authoringRevision: revision,
      seed,
      gameSeed,
      invalidGameSeed,
      worldSettings,
      setupConfig,
      canonicalConfig,
    } = useAuthoringStore.getState();
    // Guard keyboard shortcuts and debounced runs as well as the visible controls.
    if (invalidGameSeed !== null) return;
    setLocalError(null);
    const seedPolicy = parseCiv7StudioSeed(seed);
    if (!seedPolicy.ok) {
      const message = formatCiv7StudioSeedError(seedPolicy);
      setLocalError(message);
      toast(message, { variant: "error" });
      return;
    }
    const admittedSeed = seedPolicy.value;
    const gameSeedPolicy = parseCiv7StudioSeed(gameSeed);
    if (!gameSeedPolicy.ok) {
      const message = `Game ${formatCiv7StudioSeedError(gameSeedPolicy).toLowerCase()}`;
      setLocalError(message);
      toast(message, { variant: "error" });
      return;
    }
    const mapSize = getCiv7MapSizePreset(worldSettings.mapSize);
    if (admitCanonicalConfig(canonicalConfig) === undefined) {
      const message = "Browser run failed: config is invalid for this recipe.";
      setLocalError(message);
      toast(message, { variant: "error" });
      return;
    }
    const aliveMajorPlayerIds = materializeBrowserPlayerIds(worldSettings.playerCount);
    const admittedPlayerIds = new Set(aliveMajorPlayerIds);
    if (setupConfig.playerOptions.some(({ playerId }) => !admittedPlayerIds.has(playerId))) {
      const message =
        "Browser run failed: player setup overrides must target the requested player slots.";
      setLocalError(message);
      toast(message, { variant: "error" });
      return;
    }
    const playerOptionsById = new Map(
      setupConfig.playerOptions.map(({ playerId, options }) => [playerId, options] as const)
    );

    const pinned = capturePinnedSelection({
      selectedStepId: viz.selectedStepId,
      selectedLayerKey: viz.selectedLayerKey,
    });
    viz.clearStream();
    if (!pinned.retainStep) viz.setSelectedStepId(null);
    if (!pinned.retainLayer) viz.setSelectedLayerKey(null);

    runnerActions.clearError();

    const inputs = {
      recipeId: canonicalConfig.recipe,
      mapSeed: admittedSeed,
      gameSeed: gameSeedPolicy.value,
      mapSizeId: mapSize.id,
      dimensions: mapSize.dimensions,
      latitudeBounds: canonicalConfig.latitudeBounds,
      aliveMajorPlayerIds,
      options: {
        map: setupConfig.mapOptions,
        game: setupConfig.gameOptions,
        player: aliveMajorPlayerIds.map((playerId) => ({
          playerId,
          options: playerOptionsById.get(playerId) ?? {},
        })),
      },
      pipelineConfig: canonicalConfig.config,
    };
    setLastRunSnapshot(
      buildBrowserRunSnapshot({
        authoringRevision: revision,
        mapId: canonicalConfig.id,
        worldSettings,
        setup: inputs,
      })
    );
    runnerActions.start(inputs);
  }, [runnerActions, setLastRunSnapshot, setLocalError, toast, viz]);

  useEffect(() => {
    if (!autoRunActive) {
      autoRunPendingRef.current = false;
      if (autoRunTimerRef.current) {
        window.clearTimeout(autoRunTimerRef.current);
        autoRunTimerRef.current = null;
      }
    }
  }, [autoRunActive]);

  useEffect(() => {
    if (!autoRunActive) return;
    if (runInGameRunning || saveDeployRunning) return;

    if (browserRunning) {
      autoRunPendingRef.current = true;
      return;
    }

    if (lastRunSnapshot?.authoringRevision === authoringRevision) return;

    if (autoRunTimerRef.current) window.clearTimeout(autoRunTimerRef.current);
    autoRunTimerRef.current = window.setTimeout(() => {
      autoRunTimerRef.current = null;
      if (useAuthoringStore.getState().authoringRevision === authoringRevision) startBrowserRun();
    }, 300);

    return () => {
      if (!autoRunTimerRef.current) return;
      window.clearTimeout(autoRunTimerRef.current);
      autoRunTimerRef.current = null;
    };
  }, [
    autoRunActive,
    browserRunning,
    authoringRevision,
    lastRunSnapshot,
    runInGameRunning,
    saveDeployRunning,
    startBrowserRun,
  ]);

  useEffect(() => {
    if (!autoRunActive) return;
    if (browserRunning) return;
    if (runInGameRunning || saveDeployRunning) return;
    if (!autoRunPendingRef.current) return;

    autoRunPendingRef.current = false;
    if (lastRunSnapshot?.authoringRevision === authoringRevision) return;
    startBrowserRun();
  }, [
    autoRunActive,
    browserRunning,
    authoringRevision,
    lastRunSnapshot,
    runInGameRunning,
    saveDeployRunning,
    startBrowserRun,
  ]);

  const reroll = useCallback(() => {
    if (runInGameRunning || saveDeployRunning) {
      toast("Finish the current Studio operation before rerolling.", { variant: "info" });
      return;
    }
    if (useAuthoringStore.getState().invalidGameSeed !== null) return;
    setSeed(randomCiv7StudioSeed());
    startBrowserRun();
  }, [runInGameRunning, saveDeployRunning, setSeed, startBrowserRun, toast]);

  const triggerRun = useCallback(() => {
    if (runInGameRunning || saveDeployRunning) {
      toast("Finish the current Studio operation before running.", { variant: "info" });
      return;
    }
    startBrowserRun();
  }, [runInGameRunning, saveDeployRunning, startBrowserRun, toast]);

  // Auto-run deduplicates requests above, even on failure. Only a finished
  // request can supply the displayed preview or mark this revision current.
  const completedRun = browserStatus === "finished" ? lastRunSnapshot : null;
  const isDirty = completedRun?.authoringRevision !== authoringRevision;

  return {
    reroll,
    triggerRun,
    isDirty,
    completedRun,
    autoRunEnabled,
    setAutoRunEnabled,
  };
}

/** Materializes the browser simulation's contiguous player universe from authored population. */
function materializeBrowserPlayerIds(playerCount: number): readonly number[] {
  return Array.from({ length: playerCount }, (_, playerId) => playerId);
}
