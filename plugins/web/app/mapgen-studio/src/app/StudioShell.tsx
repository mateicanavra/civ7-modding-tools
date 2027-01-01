import {
  AppFooter,
  AppHeader,
  ErrorBanner,
  ExplorePanel,
  GameConsole,
  type GameConsoleProps,
  LAYOUT,
  LeftDock,
  MapConfigSaveDialog,
  PipelineStage,
  RecipePanel,
  RightDock,
  SegmentedControl,
  StageViewTabs,
} from "@civ7/mapgen-studio-ui";
import type { GenerationStatus } from "@civ7/mapgen-studio-ui/types";
import { type ComponentType, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBrowserRunner } from "../features/browserRunner/useBrowserRunner";
import { getCiv7PlayerCountOptions } from "../features/civ7Setup/mapSizes";
import { CIV7_STUDIO_SEED_MAX, CIV7_STUDIO_SEED_MIN } from "../features/civ7Setup/seedPolicy";
import { hasStudioSetupOptions } from "../features/civ7Setup/setupConfig";
import { Explore } from "../features/explore/Explore";
import { saveDisplay } from "../features/mapConfigSave/status";
import { runDisplay } from "../features/runInGame/status";
import { getRecipeDagId } from "../recipes/catalog";
import type { VizEvent } from "../shared/vizEvents";
import { useAuthoringStore } from "../stores/authoringStore";
import { useRunStore } from "../stores/runStore";
import { useViewStore } from "../stores/viewStore";
import { MAP_SIZE_OPTIONS, MAP_SIZE_SHORT } from "../ui/constants";
import { CanvasStage } from "./CanvasStage";
import { useAutoplay } from "./hooks/useAutoplay";
import { useBrowserRun } from "./hooks/useBrowserRun";
import { useConfigAuthoring } from "./hooks/useConfigAuthoring";
import { useDeckAutofit } from "./hooks/useDeckAutofit";
import { useInstallationCheck } from "./hooks/useInstallationCheck";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useLiveRuntime } from "./hooks/useLiveRuntime";
import { useReportedSeeds } from "./hooks/useReportedSeeds";
import { useRunInGame } from "./hooks/useRunInGame";
import type { RunLaunchArgs } from "./hooks/useRunInGameLaunch";
import { useSaveDeploy } from "./hooks/useSaveDeploy";
import { useSetupControls } from "./hooks/useSetupControls";
import { useSetupDataQueries } from "./hooks/useSetupDataQueries";
import { useStudioEvents } from "./hooks/useStudioEvents";
import { useStudioOperations } from "./hooks/useStudioOperations";
import { useToast } from "./hooks/useToast";
import { useViewportLayout } from "./hooks/useViewportLayout";
import { useVizSelection } from "./hooks/useVizSelection";
import { studioBusyGateMessage } from "./studioEventRecovery";

export type StudioGameBarProps = GameConsoleProps & {
  draft: RunLaunchArgs;
  previewNotice?: "changed" | "incomplete";
};

export type StudioShellProps = {
  /** The ordinary editor only observes shared activity. */
  GameBar?: ComponentType<StudioGameBarProps>;
  themePreference: "system" | "light" | "dark";
  cyclePreference(): void;
};

/** Wires the authoring, browser-run, and server-operation controllers into the Studio UI. */
export function StudioShell(props: StudioShellProps) {
  const toast = useToast();
  // The serving host declares the same-origin RPC route. An outage never changes this capability.
  const [hasLocalApi] = useState(() =>
    Boolean(document.head.querySelector('meta[name="civ7-studio-rpc"][content="/rpc"]'))
  );
  const { themePreference, cyclePreference, GameBar = GameConsole } = props;

  // The authoring store owns the one complete config used by every execution path.
  const worldSettings = useAuthoringStore((s) => s.worldSettings);
  const setWorldSettings = useAuthoringStore((s) => s.setWorldSettings);
  const seed = useAuthoringStore((s) => s.seed);
  const setSeed = useAuthoringStore((s) => s.setSeed);
  const gameSeed = useAuthoringStore((s) => s.invalidGameSeed ?? s.gameSeed);
  const gameSeedInvalid = useAuthoringStore((s) => s.invalidGameSeed !== null);
  const editGameSeed = useAuthoringStore((s) => s.editGameSeed);
  const setGameSeed = useAuthoringStore((s) => s.setGameSeed);
  const setupConfig = useAuthoringStore((s) => s.setupConfig);
  const canUndoSetupClear = useAuthoringStore((s) => s.setupBeforeClear !== null);
  const clearSetupOptions = useAuthoringStore((s) => s.clearSetupOptions);
  const undoClearSetupOptions = useAuthoringStore((s) => s.undoClearSetupOptions);
  const setSetupConfig = useAuthoringStore((s) => s.setSetupConfig);
  const canonicalConfig = useAuthoringStore((s) => s.canonicalConfig);
  const setCanonicalConfig = useAuthoringStore((s) => s.setCanonicalConfig);
  const installCanonicalConfig = useAuthoringStore((s) => s.installCanonicalConfig);
  const adoptSavedBaseline = useAuthoringStore((s) => s.adoptSavedBaseline);
  const baselineConfig = useAuthoringStore((s) => s.baselineConfig);
  const isUnnamedDraft = useAuthoringStore((s) => s.projectCopy === "unnamed");
  const hasStartingCopy = useAuthoringStore((s) => s.startingCopy !== null);
  const authoringRevision = useAuthoringStore((s) => s.authoringRevision);

  // View-only state is owned by `viewStore` (Zustand, architecture/10 §3). These
  // are presentation toggles/selections with no server coupling and no persistence
  // contract; the store is the single owner so this component no longer holds a
  // `useState` mirror. Field + setter names match the store API, so downstream
  // usage in this file is unchanged.
  const showGrid = useViewStore((s) => s.showGrid);
  const setShowGrid = useViewStore((s) => s.setShowGrid);
  const showEdges = useViewStore((s) => s.showEdges);
  const setShowEdges = useViewStore((s) => s.setShowEdges);
  const overlaySelectionId = useViewStore((s) => s.overlaySelectionId);
  const setOverlaySelectionId = useViewStore((s) => s.setOverlaySelectionId);
  const overlayOpacity = useViewStore((s) => s.overlayOpacity);
  const setOverlayOpacity = useViewStore((s) => s.setOverlayOpacity);
  // `eraMode` is read here for the explore-panel JSX; the era/overlay *write*
  // surface (`manualEra`/`setManualEra`/`setEraMode`/`overlayVariantKeyPreference`)
  // is owned by `useVizSelection`.
  const eraMode = useViewStore((s) => s.eraMode);
  const recipeSectionCollapsed = useViewStore((s) => s.recipeSectionCollapsed);
  const setRecipeSectionCollapsed = useViewStore((s) => s.setRecipeSectionCollapsed);
  const configSectionCollapsed = useViewStore((s) => s.configSectionCollapsed);
  const setConfigSectionCollapsed = useViewStore((s) => s.setConfigSectionCollapsed);
  const exploreStageExpanded = useViewStore((s) => s.exploreStageExpanded);
  const setExploreStageExpanded = useViewStore((s) => s.setExploreStageExpanded);
  const exploreStepExpanded = useViewStore((s) => s.exploreStepExpanded);
  const setExploreStepExpanded = useViewStore((s) => s.setExploreStepExpanded);
  const exploreLayersExpanded = useViewStore((s) => s.exploreLayersExpanded);
  const setExploreLayersExpanded = useViewStore((s) => s.setExploreLayersExpanded);
  const exploreWaterStatsExpanded = useViewStore((s) => s.exploreWaterStatsExpanded);
  const setExploreWaterStatsExpanded = useViewStore((s) => s.setExploreWaterStatsExpanded);
  const stageView = useViewStore((s) => s.stageView);
  const [inspectLayers, setInspectLayers] = useState(false);
  const setStageView = useViewStore((s) => s.setStageView);
  const configEditingEnabled = useViewStore((s) => s.configEditingEnabled);
  const setConfigEditingEnabled = useViewStore((s) => s.setConfigEditingEnabled);
  const pipelineSelectedStageId = useViewStore((s) => s.pipelineSelectedStageId);
  const setPipelineSelectedStageId = useViewStore((s) => s.setPipelineSelectedStageId);
  const recipeDagId = getRecipeDagId(canonicalConfig.recipe);

  // Coordination layer (init FIRST): owns the runInGame/saveDeploy operation
  // state + the single-owner error channel, and derives the busy booleans
  // synchronously so they are stable from the first render and can be threaded
  // (never republished) into the hooks below. `error`/`status` are completed in
  // host render scope after `browserRunner` exists (architecture/10 §4; §7.3/§7.4).
  const {
    runInGameOperation,
    setRunInGameOperation,
    saveDeployOperation,
    pendingSaveId,
    setPendingSaveId,
    setSaveDeployOperation,
    localError,
    setLocalError,
    clearLocalErrorIfCurrent,
    runInGameRunning,
    saveDeployRunning,
  } = useStudioOperations();

  // Viewport/layout chrome: deck canvas handle, measured viewport, docked-panel
  // geometry, and the recipe-DAG (pipeline view) read surface + expansion.
  // Initialized BEFORE `useVizState` so viz and deck-autofit can consume the
  // deck handle / viewport by reference (architecture/10 §4; init order §7.7).
  const {
    containerRef,
    viewportSize,
    deckApiRef,
    deckApiReadyTick,
    handleDeckApiReady,
    panelTop,
    panelBottom,
    handleHeaderHeightChange,
    recipeDag,
    pipelineExpandedStageIds,
    handlePipelineStageToggle,
  } = useViewportLayout({ recipe: canonicalConfig.recipe, stageView });

  const lastRunSnapshot = useRunStore((s) => s.lastRunSnapshot);
  const setRunInGameSnapshot = useRunStore((s) => s.setRunInGameSnapshot);
  const runInGameSnapshot = useRunStore((s) => s.runInGameSnapshot);

  // Seam #1: the browser-runner → viz event sink. `useBrowserRunner` needs a STABLE
  // `onVizEvent` at construction, but the real `viz.ingest` is produced by
  // `useVizSelection` which runs LATER (it reads `browserRunning`, which depends on the
  // runner). The ref breaks that cycle: the runner is handed this stable forwarder now,
  // and `vizIngestRef.current` is pointed at `viz.ingest` in render scope once it exists.
  const vizIngestRef = useRef<(event: VizEvent) => void>(() => {});
  const handleVizEvent = useCallback((event: VizEvent) => {
    vizIngestRef.current?.(event);
  }, []);

  const browserRunner = useBrowserRunner({
    enabled: true,
    onVizEvent: handleVizEvent,
  });

  const browserRunning = browserRunner.state.running;
  const sameRecipe =
    !browserRunner.state.recipeId || canonicalConfig.recipe === browserRunner.state.recipeId;

  const { daemon, installationCheck, clearInstallationCheck, onInstallationContext } =
    useInstallationCheck();

  // The displayed operation may differ from the save this draft is waiting for.
  const {
    reconcileSaveDeploy,
    checkSaveStatus,
    saveReview,
    saveAsOnly,
    openConfig,
    saveDialogState,
    closeSaveDialog,
    handleSaveDialogConfirm,
    handleSaveAsNew,
    handleSaveToCurrent,
  } = useSaveDeploy({
    enabled: hasLocalApi,
    onSaveStart: clearInstallationCheck,
    getDocument: useAuthoringStore.getState,
    saveDeployOperation,
    setPendingSaveId,
    setSaveDeployOperation,
    saveDeployRunning,
    browserRunning,
    runInGameRunning,
    installCanonicalConfig,
    adoptSavedBaseline,
    toast,
  });

  const {
    recipeArtifacts,
    recipeOptions,
    mapPicker,
    invalidateProjectMaps,
    pipelineConfig,
    setPipelineConfig,
    selectRecipe,
    configIsAdmitted,
    importInputRef,
    openImport,
    importFile,
    exportConfig,
  } = useConfigAuthoring({
    canonicalConfig,
    setCanonicalConfig,
    installCanonicalConfig: openConfig,
    toast,
  });

  // Run presentation state is session-only; cross-reload operation recovery is
  // daemon-owned through `studio.operations.current`.
  const lastRunInGameToastRef = useRef<string | null>(null);

  const { savedSetupConfigs, setupCatalog, recoverSetupData } = useSetupDataQueries(hasLocalApi);

  // Viz selection/exploration fixpoint (slice 2.7): owns `useVizState` + the full
  // stage/step/dataType/space/mode/variant/era/overlay cascade and is the sole
  // writer of the selected stage/step + the mutable `viz` object. Called here
  // (after `browserRunning` is derived — viz reads it via `allowPendingSelection`)
  // so the host-owned `vizIngestRef` event sink can be wired in render scope below,
  // and the whole `viz` handle threads onward to `useBrowserRun`, deck-autofit
  // (slice 2.7b), `backgroundGridEnabled`, and the canvas/explore JSX BY VALUE.
  const {
    viz,
    stages,
    steps,
    dataTypeOptions,
    spaceOptions,
    renderModeOptions,
    variantOptions,
    overlayOptions,
    selection,
    eraEnabled,
    eraRange,
    eraDisplayValue,
    riverLakeInspectorSummary,
    preferredLayer,
    selectPreferredLayer,
    handleStageChange,
    handleStepChange,
    handleDataTypeChange,
    handleSpaceChange,
    handleRenderModeChange,
    handleVariantChange,
    handleEraModeChange,
    handleEraValueChange,
    handleRiverLakeInspectorLayerSelect,
  } = useVizSelection({
    recipe: canonicalConfig.recipe,
    recipeArtifacts,
    browserRunning,
    setLocalError,
  });
  // The worker needs a stable event sink before the visualization hook subscribes.
  vizIngestRef.current = viz.ingest;
  // Deck-camera auto-fit (slice 2.7b): the ordered per-space + first-paint refit
  // pair and their guard refs, consuming the viz read-projection BY VALUE and the
  // deck handle / viewport from `useViewportLayout`. Lifted AFTER `useVizSelection`.
  const { handleFitView } = useDeckAutofit({ deckApiRef, viewportSize, deckApiReadyTick, viz });

  const previewError = sameRecipe ? browserRunner.state.error : null;

  // Selected stage/step are part of the view surface — owned by `viewStore`
  // (single owner; no App-local mirror), per architecture/10 §3.
  const selectedStageId = useViewStore((s) => s.selectedStageId);
  const selectedStepId = useViewStore((s) => s.selectedStepId);
  // `setSelectedStepId` is still threaded into `useKeyboardShortcuts` here;
  // `setSelectedStageId` and the stage/step memos + clamp effects moved into
  // `useVizSelection` (their sole writer).
  const setSelectedStepId = useViewStore((s) => s.setSelectedStepId);

  // Browser-run command + auto-run orchestration (slice 2.6). The runner
  // instance + `browserRunning` derivation + `vizIngestRef` sink wiring stay in
  // host render scope above (they must straddle the host-owned `viz` call, which
  // reads `browserRunning`); the command surface — `startBrowserRun`, the atomic
  // auto-run trio, `reroll`/`triggerRun`, and `isDirty` — lives in the hook. Busy
  // flags are threaded from `useStudioOperations` (never re-derived here).
  const { reroll, triggerRun, isDirty, completedRun, autoRunEnabled, setAutoRunEnabled } =
    useBrowserRun({
      runnerActions: browserRunner.actions,
      browserStatus: !browserRunning && !sameRecipe ? "idle" : browserRunner.state.status,
      viz,
      runInGameRunning,
      saveDeployRunning,
      toast,
      setLocalError,
    });

  const inspection = completedRun ? browserRunner.state.inspection : undefined;
  const hasLayers = Boolean(sameRecipe && preferredLayer);
  // A populated first step can mask the recipe's preferred layer. Apply the
  // hint once per recipe, then keep the author's selection across previews.
  const generation = browserRunner.state.generation;
  const opened = useRef<{ recipe: string; generation: number } | undefined>(undefined);
  useEffect(() => {
    if (!completedRun || !hasLayers || generation === undefined) return;
    if (opened.current?.generation === generation) return;
    const firstPreview = opened.current?.recipe !== canonicalConfig.recipe;
    opened.current = { recipe: canonicalConfig.recipe, generation };
    if (
      (firstPreview && recipeArtifacts.layerHints?.preferredDataTypeKey) ||
      (!inspection && !viz.effectiveLayer)
    )
      selectPreferredLayer();
  }, [
    canonicalConfig.recipe,
    completedRun,
    generation,
    hasLayers,
    inspection,
    recipeArtifacts.layerHints,
    selectPreferredLayer,
    viz.effectiveLayer,
  ]);
  const exploring = Boolean(inspection && (!inspectLayers || !hasLayers));
  const settingsPaths = recipeArtifacts.uiMeta.stages
    .find((stage) => stage.stageId === selectedStageId)
    ?.steps.find((step) => step.fullStepId === selectedStepId)?.settingsPaths;
  // One panel can focus a shared root. Otherwise keep all inputs editable.
  const root = settingsPaths?.[0]?.[0];
  const focusRoot = settingsPaths?.every(([key]) => key === root) ? root : undefined;
  const [watching, setWatching] = useState(false);
  const { liveRuntime, setLiveRuntime } = useLiveRuntime(watching);
  const reportedSeeds = useReportedSeeds(watching, liveRuntime, toast);

  const status: GenerationStatus = browserRunning ? "running" : previewError ? "error" : "ready";

  const { runInGameCurrentRelation, copyRunInGameDiagnostics } = useRunInGame({
    authoringRevision,
    runInGameOperation,
    runInGameSnapshot,
    lastRunInGameToastRef,
    toast,
  });

  const autoplay = useAutoplay({
    liveRuntime,
    setLiveRuntime,
    browserRunning,
    runInGameRunning,
    saveDeployRunning,
    toast,
  });

  const {
    setupControlOptions,
    headerSetupState,
    savedSetupConfigModified,
    handleSavedSetupConfigChange,
    handleLeaderChange,
    handleCivilizationChange,
    handleDifficultyChange,
    handleGameSpeedChange,
    handleStartPositionChange,
  } = useSetupControls({
    setupConfig,
    seed,
    gameSeed,
    worldSettings,
    setSetupConfig,
    setSeed,
    setGameSeed,
    setWorldSettings,
    savedSetupConfigs,
    setupCatalog,
    toast,
  });

  // The subscription hello marks historical terminal operations as handled so a cold
  // reload does not replay their toast. Direct terminal events remain toast-producing.
  const markRunInGameToastHandled = useCallback((requestId: string) => {
    lastRunInGameToastRef.current = requestId;
  }, []);

  const studioStart = useStudioEvents({
    enabled: hasLocalApi,
    onDaemonReady: recoverSetupData,
    onInstallationContext,
    invalidateProjectMaps,
    currentRunInGameOperation: runInGameOperation,
    setRunInGameOperation,
    setSaveDeployOperation,
    reconcileSaveDeploy,
    markRunInGameToastHandled,
    setLocalError,
    clearLocalError: clearLocalErrorIfCurrent,
  });

  const gameOperationBusyLabel = studioBusyGateMessage({
    subject: "Game controls",
    browserRunning,
    runInGameRunning,
    saveDeployRunning,
  });
  const worldOperationBusyLabel = studioBusyGateMessage({
    subject: "World controls",
    browserRunning,
    runInGameRunning,
    saveDeployRunning,
  });

  useKeyboardShortcuts({
    stages,
    steps,
    dataTypeOptions,
    selectedStageId,
    selectedStepId,
    selectedDataTypeId: selection?.dataTypeId ?? null,
    handleStageChange,
    setSelectedStepId,
    handleDataTypeChange,
    run: triggerRun,
    reroll,
    toggleRightPanel: () => {
      const rightCollapsed =
        !exploreStageExpanded &&
        !exploreStepExpanded &&
        !exploreLayersExpanded &&
        !exploreWaterStatsExpanded;
      const next = rightCollapsed;
      setExploreStageExpanded(next);
      setExploreStepExpanded(next);
      setExploreLayersExpanded(next);
      setExploreWaterStatsExpanded(next);
    },
    toggleLeftPanel: () => {
      const leftCollapsed = recipeSectionCollapsed && configSectionCollapsed;
      const next = !leftCollapsed;
      setRecipeSectionCollapsed(next);
      setConfigSectionCollapsed(next);
    },
  });

  // Host-render derivation (§7.6): composes the view-store `showGrid` toggle with the
  // by-value `viz` read-projection, so it lives where both are in scope rather than in a
  // hook owning only one. Fed straight to `CanvasStage`.
  const backgroundGridEnabled = useMemo(() => {
    if (!showGrid) return false;
    // The graticule is CANVAS substrate, not layer furniture: once a manifest
    // exists it follows the user's grid toggle on EVERY stage — including
    // steps with no visible layers (the canvas stays a ready survey field,
    // not dead space). A layer may still opt out via meta. The old
    // points/segments-only gate made the grid vanish the moment a tile/mesh
    // layer was selected — i.e. on most stage switches. Pre-manifest, the
    // awaiting-matter overlay carries its own graticule.
    if (!viz.manifest) return false;
    if (viz.effectiveLayer?.meta?.showGrid === false) return false;
    return true;
  }, [showGrid, viz.effectiveLayer, viz.manifest]);

  const saveProgress = saveDisplay(
    (saveReview || saveAsOnly) && saveDeployOperation?.status !== "running"
      ? null
      : saveDeployOperation,
    pendingSaveId
  );
  const header = (
    <AppHeader
      themePreference={themePreference}
      onThemeCycle={cyclePreference}
      showGrid={showGrid}
      onShowGridChange={setShowGrid}
      gameSeed={gameSeed}
      onGameSeedChange={editGameSeed}
      gameSeedError={
        gameSeedInvalid
          ? `Enter a whole number from ${CIV7_STUDIO_SEED_MIN} to ${CIV7_STUDIO_SEED_MAX} to preview.`
          : undefined
      }
      setup={headerSetupState}
      setupAction={
        canUndoSetupClear
          ? { kind: "undo", onSelect: () => undoClearSetupOptions(setupConfig) }
          : hasStudioSetupOptions(setupConfig)
            ? { kind: "clear", onSelect: () => clearSetupOptions(setupConfig) }
            : undefined
      }
      setupOptions={setupControlOptions}
      savedConfigModified={savedSetupConfigModified}
      onSavedConfigChange={hasLocalApi ? handleSavedSetupConfigChange : undefined}
      onLeaderChange={handleLeaderChange}
      onCivilizationChange={handleCivilizationChange}
      onDifficultyChange={handleDifficultyChange}
      onGameSpeedChange={handleGameSpeedChange}
      startPosition={{
        value: setupConfig.mapOptions.StartPosition ?? "",
        options: setupControlOptions.startPositionOptions,
        onChange: handleStartPositionChange,
      }}
      onHeaderHeightChange={handleHeaderHeightChange}
      gameConsole={
        hasLocalApi ? (
          <GameBar
            previewNotice={
              lastRunSnapshot && isDirty ? (completedRun ? "changed" : "incomplete") : undefined
            }
            draft={{
              origin: daemon,
              studioStart,
              seed,
              gameSeed,
              worldSettings,
              canonicalConfig,
              setupConfig,
              authoringRevision,
              runInGameOperation,
              setRunInGameOperation,
              runInGameRunning,
              saveDeployRunning,
              setRunInGameSnapshot,
              setLocalError,
              toast,
            }}
            liveRuntime={liveRuntime}
            reportedSeeds={reportedSeeds}
            {...autoplay}
            onToggleLive={() => setWatching((value) => !value)}
            isWatching={watching}
            operationControlsDisabled={browserRunning || runInGameRunning || saveDeployRunning}
            operationBusyLabel={gameOperationBusyLabel}
            isRunInGameRunning={runInGameRunning}
            runInGameStatus={runDisplay(runInGameOperation)}
            runInGameCurrentRelation={runInGameCurrentRelation}
            onCopyRunInGameDiagnostics={copyRunInGameDiagnostics}
            saveDeployStatus={saveProgress}
          />
        ) : (
          <span className="text-data text-muted-foreground">
            Standalone preview · Open local Studio to play
          </span>
        )
      }
    />
  );

  const leftPanel = (
    <RecipePanel
      previewImpact={
        completedRun && !isDirty && !gameSeedInvalid ? browserRunner.state.impact : undefined
      }
      config={pipelineConfig}
      baselineConfig={baselineConfig}
      configSchema={recipeArtifacts.configSchema}
      onConfigChange={setPipelineConfig}
      recipeOptions={recipeOptions}
      mapPicker={{ ...mapPicker, allowProjectMaps: hasLocalApi }}
      installationCheck={
        hasLocalApi &&
        !saveAsOnly &&
        !saveReview &&
        !checkSaveStatus &&
        !saveDeployRunning &&
        !runInGameRunning
          ? installationCheck
          : undefined
      }
      focusRoot={focusRoot}
      recipeId={canonicalConfig.recipe}
      onRecipeChange={selectRecipe}
      isUnnamedDraft={isUnnamedDraft}
      onSaveToCurrent={
        hasLocalApi && hasStartingCopy && !saveAsOnly && !saveReview
          ? handleSaveToCurrent
          : undefined
      }
      onSaveAsNew={hasLocalApi && !saveReview ? handleSaveAsNew : undefined}
      saveReview={saveReview}
      onCheckSaveStatus={checkSaveStatus}
      onImportConfig={openImport}
      onExportConfig={exportConfig}
      isSaveDeployRunning={saveDeployRunning}
      saveDeployStatus={saveProgress}
      isSaveDisabled={browserRunning || runInGameRunning || saveDeployRunning}
      isDirty={isDirty}
      configEditingEnabled={configEditingEnabled && configIsAdmitted}
      onConfigEditingEnabledChange={setConfigEditingEnabled}
      recipeCollapsed={recipeSectionCollapsed}
      onRecipeCollapsedChange={setRecipeSectionCollapsed}
      configCollapsed={configSectionCollapsed}
      onConfigCollapsedChange={setConfigSectionCollapsed}
    />
  );

  const rightPanel = (
    <ExplorePanel
      stages={stages}
      selectedStage={selectedStageId}
      onSelectedStageChange={handleStageChange}
      steps={steps}
      selectedStep={selectedStepId}
      onSelectedStepChange={handleStepChange}
      dataTypeOptions={dataTypeOptions}
      selectedDataType={selection?.dataTypeId ?? ""}
      onSelectedDataTypeChange={handleDataTypeChange}
      spaceOptions={spaceOptions}
      selectedSpace={selection?.spaceId ?? ""}
      onSelectedSpaceChange={handleSpaceChange}
      renderModeOptions={renderModeOptions}
      selectedRenderMode={selection?.renderModeId ?? ""}
      onSelectedRenderModeChange={handleRenderModeChange}
      variantOptions={variantOptions}
      selectedVariant={selection?.variantId ?? ""}
      onSelectedVariantChange={handleVariantChange}
      overlayOptions={overlayOptions}
      selectedOverlay={overlaySelectionId}
      onSelectedOverlayChange={setOverlaySelectionId}
      overlayOpacity={overlayOpacity}
      onOverlayOpacityChange={setOverlayOpacity}
      eraEnabled={eraEnabled}
      eraMode={eraMode}
      eraValue={eraDisplayValue}
      eraMin={eraRange?.min ?? 1}
      eraMax={eraRange?.max ?? 1}
      onEraModeChange={handleEraModeChange}
      onEraValueChange={handleEraValueChange}
      showEdges={showEdges}
      onShowEdgesChange={setShowEdges}
      showDebugLayers={viz.showDebugLayers}
      onShowDebugLayersChange={viz.setShowDebugLayers}
      onFitView={handleFitView}
      stageExpanded={exploreStageExpanded}
      onStageExpandedChange={setExploreStageExpanded}
      stepExpanded={exploreStepExpanded}
      onStepExpandedChange={setExploreStepExpanded}
      layersExpanded={exploreLayersExpanded}
      onLayersExpandedChange={setExploreLayersExpanded}
      riverLakeInspectorSummary={riverLakeInspectorSummary}
      onRiverLakeInspectorLayerSelect={handleRiverLakeInspectorLayerSelect}
      waterStatsExpanded={exploreWaterStatsExpanded}
      onWaterStatsExpandedChange={setExploreWaterStatsExpanded}
    />
  );

  const footer = (
    <AppFooter
      status={status}
      lastRun={completedRun}
      preview={
        completedRun
          ? {
              inputs: isDirty ? null : completedRun,
              unavailable: browserRunner.state.evidence?.unavailable ?? [],
            }
          : undefined
      }
      globalSettings={worldSettings}
      onGlobalSettingsChange={setWorldSettings}
      seed={seed}
      onSeedChange={setSeed}
      previewBlocked={gameSeedInvalid}
      onRun={triggerRun}
      onReroll={reroll}
      isRunning={browserRunning}
      isRunInGameRunning={runInGameRunning}
      isSaveDeployRunning={saveDeployRunning}
      operationBusyLabel={worldOperationBusyLabel}
      isDirty={isDirty}
      onToast={(message) => toast(message, { variant: "success" })}
      autoRunEnabled={autoRunEnabled}
      onAutoRunEnabledChange={setAutoRunEnabled}
      mapSizeOptions={MAP_SIZE_OPTIONS}
      mapSizeShortLabels={MAP_SIZE_SHORT}
      playerCountOptions={getCiv7PlayerCountOptions(worldSettings.mapSize)}
      seedMin={CIV7_STUDIO_SEED_MIN}
      seedMax={CIV7_STUDIO_SEED_MAX}
    />
  );

  // The Game bar announces its own live observations independently of operations.
  const liveStatusAnnouncement = [
    status === "running"
      ? "Generating map"
      : status === "error"
        ? "Generation error"
        : isDirty
          ? "Modified"
          : "Ready",
    runInGameOperation ? `Run in Game ${runInGameOperation.phase}` : null,
    saveProgress?.active ? `Save/deploy ${saveProgress.phase}` : null,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <div ref={containerRef} className="relative w-full min-h-screen bg-background">
      {/* Skip link: first focusable element, visually hidden until focused. */}
      <a
        href="#map-preview"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:border focus:border-border focus:bg-popover focus:px-3 focus:py-2 focus:text-data focus:font-medium focus:text-foreground focus:shadow-md focus:outline-none focus:ring-1 focus:ring-ring"
      >
        Skip to map preview
      </a>
      {/* Polite live region (visually hidden mirror of the run/live status). */}
      <div aria-live="polite" className="sr-only">
        {liveStatusAnnouncement}
      </div>
      {/*
        Skip-link target. Previously `display:contents`, which removes the
        element from the box tree — the browser can't focus or scroll to it, so
        the skip link landed nowhere. It is now a real, laid-out box that fills
        the stage (`absolute inset-0`, identical to the CanvasStage fill it
        wraps), keeping it in the a11y tree and focusable via `tabIndex={-1}`
        without changing the visual layout.
      */}
      <main
        id="map-preview"
        aria-label={stageView === "pipeline" ? "Recipe pipeline" : "Map preview"}
        tabIndex={-1}
        className="absolute inset-0"
      >
        {/* The map stage stays MOUNTED (just not painted) while the pipeline
            view is up: deck camera state and in-flight generation loops are
            untouched — behavior parity (mapgen-studio-dag-tab). */}
        <div
          className={`absolute inset-0 ${stageView === "pipeline" || exploring || !sameRecipe ? "invisible" : ""}`}
        >
          <CanvasStage
            apiRef={deckApiRef}
            onApiReady={handleDeckApiReady}
            layers={viz.deck.layers}
            effectiveLayer={viz.effectiveLayer}
            viewportSize={viewportSize}
            activeBounds={viz.activeBounds}
            backgroundGridEnabled={backgroundGridEnabled}
            hasManifest={Boolean(viz.manifest)}
          />
        </div>
        {inspection && completedRun ? (
          <div
            className={`absolute inset-0 ${stageView === "pipeline" || !exploring ? "invisible" : ""}`}
          >
            <Explore
              key={browserRunner.state.generation}
              view={inspection}
              generation={browserRunner.state.generation}
              comparison={browserRunner.state.impact?.spatial}
              baselines={browserRunner.baselines}
              title={recipeArtifacts.label}
              seed={completedRun.seed}
              dirty={isDirty || gameSeedInvalid}
              grid={showGrid}
              viewport={viewportSize}
              top={panelTop}
              bottom={panelBottom}
            />
          </div>
        ) : null}
        {stageView === "map" && (!sameRecipe || (completedRun && !inspection && !hasLayers)) ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-data">
            <h2 className="font-semibold text-base">{recipeArtifacts.label}</h2>
            <p>
              {completedRun
                ? "Preview complete. This run has no map layers."
                : browserRunning
                  ? "Generating preview…"
                  : "Choose Run to preview this draft."}
            </p>
          </div>
        ) : null}
        {stageView === "pipeline" ? (
          <PipelineStage
            recipeId={recipeDagId}
            dag={recipeDag.dag}
            status={recipeDag.status}
            error={recipeDag.error}
            expandedStageIds={pipelineExpandedStageIds}
            selectedStageId={pipelineSelectedStageId || null}
            onToggleStage={handlePipelineStageToggle}
            onSelectStage={setPipelineSelectedStageId}
            topInset={panelTop}
            bottomInset={panelBottom}
          />
        ) : null}
      </main>
      <MapConfigSaveDialog
        open={saveDialogState.open}
        initialName={saveDialogState.name}
        initialDescription={saveDialogState.description}
        onCancel={closeSaveDialog}
        onConfirm={handleSaveDialogConfirm}
      />
      <input
        ref={importInputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={(event) => {
          void importFile(event);
        }}
      />

      <LeftDock top={panelTop} bottom={panelBottom}>
        {leftPanel}
      </LeftDock>
      {/* The Explore dock is map-scoped (run stage/step navigation, layers,
          camera); it leaves the stage when the pipeline view is active. */}
      {stageView === "map" && !exploring && sameRecipe ? (
        <RightDock top={panelTop} bottom={panelBottom}>
          {rightPanel}
        </RightDock>
      ) : null}

      {/* On narrow screens, center in the gap between unequal docks. Reserve the
          same gap on Pipeline so the tabs stay put when Explore disappears. */}
      <div
        className="@container pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center gap-2"
        style={{
          top: panelTop,
          ...(viewportSize.width < 900 && {
            left: LAYOUT.SPACING + LAYOUT.PANEL_WIDTH,
            right: LAYOUT.SPACING + LAYOUT.EXPLORE_PANEL_WIDTH,
          }),
        }}
      >
        {inspection ? (
          <SegmentedControl
            aria-label="Stage view"
            className="pointer-events-auto rounded-lg border-border bg-popover/95 p-1 backdrop-blur-sm"
            value={stageView === "pipeline" ? "pipeline" : exploring ? "explore" : "layers"}
            items={[
              { value: "explore", label: "Explore", children: "Explore" },
              { value: "layers", label: "Layers", children: "Layers", disabled: !hasLayers },
              { value: "pipeline", label: "Pipeline", children: "Pipeline" },
            ]}
            onValueChange={(view) => {
              if (view === "layers" && preferredLayer && !viz.effectiveLayer) {
                selectPreferredLayer();
              }
              if (view !== "pipeline") setInspectLayers(view === "layers");
              setStageView(view === "pipeline" ? "pipeline" : "map");
            }}
          />
        ) : (
          <StageViewTabs
            value={stageView}
            onValueChange={setStageView}
            top={0}
            className="pointer-events-auto static translate-x-0 @max-[10rem]:[&_span]:sr-only"
          />
        )}
        <ErrorBanner
          message={localError ?? previewError}
          top={0}
          className="pointer-events-auto static translate-x-0 wrap-anywhere"
        />
      </div>

      {header}
      {footer}
    </div>
  );
}
