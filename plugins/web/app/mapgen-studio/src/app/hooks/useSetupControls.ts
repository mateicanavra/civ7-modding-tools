import type { AppHeaderSetupState } from "@swooper/mapgen-studio-ui";
import { useCallback, useMemo } from "react";

import {
  formatCiv7StudioSeedError,
  parseCiv7StudioSeed,
} from "../../features/civ7Setup/seedPolicy";
import {
  type Civ7StudioSetupConfig,
  clearStudioSetupSavedConfig,
  getLocalPlayerSetup,
  optionRowsFromParameter,
  studioLaunchMatchesSavedConfig,
  studioSavedWorldSettingsFromConfigFile,
  studioSetupConfigFromSavedConfigFile,
  updateStudioSetupGameOption,
  updateStudioSetupPlayerOption,
} from "../../features/civ7Setup/setupConfig";
import {
  ensureSelectOption,
  findSetupParameterLike,
  mergeSelectOptions,
  setupCatalogOptions,
} from "../../features/civ7Setup/setupOptions";
import type { AuthoringState } from "../../stores/authoringStore";
import type { UseLiveRuntimeResult } from "./useLiveRuntime";
import type { SavedSetupConfigsView, SetupCatalogView } from "./useSetupDataQueries";
import type { ToastFn } from "./useToast";

export type UseSetupControlsArgs = {
  /** Current authoring setup config (from `useAuthoringStore`). */
  setupConfig: AuthoringState["setupConfig"];
  /** Current authored map seed used by generation and saved-config exactness. */
  seed: AuthoringState["seed"];
  /** Current authored game seed used by Civ7 setup and saved-config exactness. */
  gameSeed: AuthoringState["gameSeed"];
  /** Current map size and player count used by generation and saved-config exactness. */
  worldSettings: AuthoringState["worldSettings"];
  /** Setter for the authoring setup config (from `useAuthoringStore`). */
  setSetupConfig: AuthoringState["setSetupConfig"];
  /** Setter for the generation seed — saved-config seed adoption. */
  setSeed: AuthoringState["setSeed"];
  /** Setter for the Civ7 game seed — saved-config seed adoption. */
  setGameSeed: AuthoringState["setGameSeed"];
  /** Setter for map size/player count identities proved by a saved configuration. */
  setWorldSettings: AuthoringState["setWorldSettings"];
  /** Saved-config READ view (from `useSetupDataQueries`). */
  savedSetupConfigs: SavedSetupConfigsView;
  /** Setup-catalog READ view (from `useSetupDataQueries`). */
  setupCatalog: SetupCatalogView;
  /** Live setup snapshot (from `useLiveRuntime`) — feeds the setup-options projection. */
  liveSetup: UseLiveRuntimeResult["liveSetup"];
  toast: ToastFn;
};

/** A single Civ7 setup-control select option group (value/label rows). */
type SetupControlSelectOptions = ReadonlyArray<{ value: string; label: string }>;

/** Shape of the memoized setup-control options object (one group per control). */
type SetupControlOptions = {
  savedConfigOptions: SetupControlSelectOptions;
  leaderOptions: SetupControlSelectOptions;
  civilizationOptions: SetupControlSelectOptions;
  difficultyOptions: SetupControlSelectOptions;
  gameSpeedOptions: SetupControlSelectOptions;
};

export type UseSetupControlsResult = {
  /** Derived Civ7 setup-control select options (saved config + leader/civ/difficulty/speed). */
  setupControlOptions: SetupControlOptions;
  /** AppHeader's game-setup view-model (E4a) — derived from the authored setup config. */
  headerSetupState: AppHeaderSetupState;
  /** True when authored setup, seeds, map size, or player count diverges from saved evidence. */
  savedSetupConfigModified: boolean;
  /** Applies the saved setup and adopts every seed/world identity the file proves. */
  handleSavedSetupConfigChange: (configId: string) => void;
  /** AppHeader intent: set/clear ("" = clear) the local player's leader. */
  handleLeaderChange: (value: string) => void;
  /** AppHeader intent: set/clear the local player's civilization. */
  handleCivilizationChange: (value: string) => void;
  /** AppHeader intent: set/clear the game `Difficulty`. */
  handleDifficultyChange: (value: string) => void;
  /** AppHeader intent: set/clear the game speed. */
  handleGameSpeedChange: (value: string) => void;
};

function adoptSavedSeed(
  label: "Map" | "Game",
  value: unknown,
  setValue: AuthoringState["setSeed"],
  toast: ToastFn
): void {
  if (value === undefined) return;
  const parsed = parseCiv7StudioSeed(value);
  if (parsed.ok) {
    setValue(String(parsed.value));
    return;
  }
  toast(`Saved config ${label.toLowerCase()} seed ignored: ${formatCiv7StudioSeedError(parsed)}`, {
    variant: "info",
  });
}

/**
 * `deriveAppHeaderSetupState` — the app container's projection of the authored
 * setup config into AppHeader's `AppHeaderSetupState` view-model (E4a redesign,
 * structure-rewire §5). Field-for-field the reads the pre-redesign AppHeader
 * performed inline: saved-config ref (id + displayName only), the local
 * player's leader/civilization, the game `Difficulty`, and the game speed.
 * "" = unset throughout. Pure + exported so the markup-pin test composes the
 * REAL derivation with the package AppHeader.
 */
export function deriveAppHeaderSetupState(
  config: Civ7StudioSetupConfig,
  localPlayerId = 0
): AppHeaderSetupState {
  const localPlayerSetup = getLocalPlayerSetup(config, localPlayerId);
  return {
    savedConfig: config.savedConfig
      ? { id: config.savedConfig.id, displayName: config.savedConfig.displayName }
      : null,
    leaderId: String(localPlayerSetup.options.PlayerLeader ?? ""),
    civilizationId: String(localPlayerSetup.options.PlayerCivilization ?? ""),
    difficultyId: String(config.gameOptions.Difficulty ?? ""),
    gameSpeedId: String(config.gameOptions.GameSpeeds ?? ""),
  };
}

/** Derive header choices from the draft and available setup observations. */
export function useSetupControls(args: UseSetupControlsArgs): UseSetupControlsResult {
  const {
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
    liveSetup,
    toast,
  } = args;

  const localPlayerId = liveSetup.setup?.localPlayerId ?? 0;

  const setupControlOptions = useMemo(() => {
    const setup = liveSetup.setup;
    const parameters = setup?.parameters ?? [];
    const playerParameters =
      setup?.players.find((player) => player.playerId === localPlayerId)?.parameters ?? [];
    const localPlayer = getLocalPlayerSetup(setupConfig, localPlayerId);
    const gameOptions = setupConfig.gameOptions;
    const playerOptions = localPlayer.options;
    const savedConfigOptions = [
      {
        value: "",
        label: savedSetupConfigs.status === "idle" ? "Loading configs" : "No saved config",
      },
      ...savedSetupConfigs.configurations.map((config) => ({
        value: config.id,
        label: config.displayName,
      })),
    ];
    const leader = playerOptions.PlayerLeader;
    const civilization = playerOptions.PlayerCivilization;
    const difficulty = gameOptions.Difficulty;
    const gameSpeed = gameOptions.GameSpeeds;
    const catalog = setupCatalog.catalog;
    return {
      savedConfigOptions: ensureSelectOption(savedConfigOptions, setupConfig.savedConfig?.id),
      leaderOptions: ensureSelectOption(
        mergeSelectOptions(
          [{ value: "", label: "Leader" }],
          optionRowsFromParameter(findSetupParameterLike(playerParameters, "PlayerLeader")),
          setupCatalogOptions(catalog?.leaders)
        ),
        leader
      ),
      civilizationOptions: ensureSelectOption(
        mergeSelectOptions(
          [{ value: "", label: "Civilization" }],
          optionRowsFromParameter(findSetupParameterLike(playerParameters, "PlayerCivilization")),
          setupCatalogOptions(catalog?.civilizations)
        ),
        civilization
      ),
      difficultyOptions: ensureSelectOption(
        mergeSelectOptions(
          [{ value: "", label: "Difficulty" }],
          optionRowsFromParameter(findSetupParameterLike(parameters, "Difficulty")),
          setupCatalogOptions(catalog?.difficulties)
        ),
        difficulty
      ),
      gameSpeedOptions: ensureSelectOption(
        mergeSelectOptions(
          [{ value: "", label: "Speed" }],
          optionRowsFromParameter(findSetupParameterLike(parameters, "GameSpeeds")),
          setupCatalogOptions(catalog?.gameSpeeds)
        ),
        gameSpeed
      ),
    };
  }, [
    liveSetup.setup,
    localPlayerId,
    savedSetupConfigs.configurations,
    savedSetupConfigs.status,
    setupCatalog.catalog,
    setupConfig,
  ]);

  // Config precedence: the selector claims the saved file only while every
  // launch input governed by that file (setup, seeds, map size, player count) matches.
  const savedSetupConfigModified = useMemo(() => {
    const selectedId = setupConfig.savedConfig?.id;
    if (!selectedId) return false;
    const savedConfig = savedSetupConfigs.configurations.find((config) => config.id === selectedId);
    if (!savedConfig) return true;
    return !studioLaunchMatchesSavedConfig({
      setupConfig,
      seed,
      gameSeed,
      mapSize: worldSettings.mapSize,
      playerCount: worldSettings.playerCount,
      savedConfig,
    });
  }, [gameSeed, savedSetupConfigs.configurations, seed, setupConfig, worldSettings]);

  const handleSavedSetupConfigChange = useCallback(
    (configId: string) => {
      const savedConfig = savedSetupConfigs.configurations.find((config) => config.id === configId);
      if (!savedConfig) {
        setSetupConfig((current) => clearStudioSetupSavedConfig(current));
        return;
      }
      setSetupConfig(studioSetupConfigFromSavedConfigFile(savedConfig));
      adoptSavedSeed("Map", savedConfig.summary.mapSeed, setSeed, toast);
      adoptSavedSeed("Game", savedConfig.summary.gameSeed, setGameSeed, toast);
      const savedWorldSettings = studioSavedWorldSettingsFromConfigFile(savedConfig);
      if (
        savedWorldSettings.mapSize !== undefined ||
        savedWorldSettings.playerCount !== undefined
      ) {
        setWorldSettings((current) => ({ ...current, ...savedWorldSettings }));
      }
    },
    [
      savedSetupConfigs.configurations,
      setGameSeed,
      setSeed,
      setSetupConfig,
      setWorldSettings,
      toast,
    ]
  );

  // The E4a header intents (structure-rewire §4.7/§5): the update composition
  // the pre-redesign AppHeader performed inline, moved to the container. Each
  // uses the functional setter form (the hook's existing pattern for
  // `clearStudioSetupSavedConfig`) so updates compose off the CURRENT config;
  // "" clears the option (`value || undefined`, exactly as before).
  const handleLeaderChange = useCallback(
    (value: string) => {
      setSetupConfig((current) =>
        updateStudioSetupPlayerOption(current, "PlayerLeader", value || undefined, localPlayerId)
      );
    },
    [localPlayerId, setSetupConfig]
  );
  const handleCivilizationChange = useCallback(
    (value: string) => {
      setSetupConfig((current) =>
        updateStudioSetupPlayerOption(
          current,
          "PlayerCivilization",
          value || undefined,
          localPlayerId
        )
      );
    },
    [localPlayerId, setSetupConfig]
  );
  const handleDifficultyChange = useCallback(
    (value: string) => {
      setSetupConfig((current) =>
        updateStudioSetupGameOption(current, "Difficulty", value || undefined)
      );
    },
    [setSetupConfig]
  );
  const handleGameSpeedChange = useCallback(
    (value: string) => {
      setSetupConfig((current) =>
        updateStudioSetupGameOption(current, "GameSpeeds", value || undefined)
      );
    },
    [setSetupConfig]
  );

  const headerSetupState = useMemo(
    () => deriveAppHeaderSetupState(setupConfig, localPlayerId),
    [localPlayerId, setupConfig]
  );

  return {
    setupControlOptions,
    headerSetupState,
    savedSetupConfigModified,
    handleSavedSetupConfigChange,
    handleLeaderChange,
    handleCivilizationChange,
    handleDifficultyChange,
    handleGameSpeedChange,
  };
}
