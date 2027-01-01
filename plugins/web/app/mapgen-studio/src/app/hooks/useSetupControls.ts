import { CIV7_SETUP_DOMAIN_EVIDENCE } from "@civ7/map-policy/setup";
import type { AppHeaderSetupState } from "@civ7/mapgen-studio-ui";
import { useCallback, useMemo } from "react";

import { getCiv7MapSizePreset } from "../../features/civ7Setup/mapSizes";
import {
  formatCiv7StudioSeedError,
  parseCiv7StudioSeed,
} from "../../features/civ7Setup/seedPolicy";
import {
  type Civ7StudioSetupConfig,
  clearStudioSetupSavedConfig,
  getLocalPlayerSetup,
  labelForCiv7SetupValue,
  studioLaunchMatchesSavedConfig,
  studioSavedWorldSettingsFromConfigFile,
  studioSetupConfigFromSavedConfigFile,
  updateStudioSetupGameOption,
  updateStudioSetupMapOption,
  updateStudioSetupPlayerOption,
} from "../../features/civ7Setup/setupConfig";
import {
  ensureSelectOption,
  mergeSelectOptions,
  setupCatalogOptions,
} from "../../features/civ7Setup/setupOptions";
import type { AuthoringState } from "../../stores/authoringStore";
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
  startPositionOptions: SetupControlSelectOptions;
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
  handleStartPositionChange: (value: string) => void;
};

// Only general-purpose choices here. Historical starts require a compatible authored map.
const startPositions =
  CIV7_SETUP_DOMAIN_EVIDENCE.find((domain) => domain.id === "StandardMapStartPositions")
    ?.declaredValues.filter(
      (value) => value === "START_POSITION_STANDARD" || value === "START_POSITION_BALANCED"
    )
    .map((value) => ({ value, label: labelForCiv7SetupValue(value) })) ?? [];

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

// The daemon's slug can name more than one file. Use its full reference in
// the picker, including re-apply after edits, but retain the native id on the wire.
function fileKey(ref: NonNullable<Civ7StudioSetupConfig["savedConfig"]>) {
  return JSON.stringify([ref.id, ref.fileName, ref.displayName]);
}

/** Project the selected file and local player's choices into the header without changing the launch request. */
export function deriveAppHeaderSetupState(
  config: Civ7StudioSetupConfig,
  localPlayerId = 0
): AppHeaderSetupState {
  const localPlayerSetup = getLocalPlayerSetup(config, localPlayerId);
  return {
    savedConfig: config.savedConfig
      ? { id: fileKey(config.savedConfig), displayName: config.savedConfig.displayName }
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
    toast,
  } = args;

  const selectedId = setupConfig.savedConfig && fileKey(setupConfig.savedConfig);
  const selectedFile = savedSetupConfigs.configurations.find(
    (config) => fileKey(config) === selectedId
  );
  const setupControlOptions = useMemo(() => {
    const localPlayer = getLocalPlayerSetup(setupConfig);
    const gameOptions = setupConfig.gameOptions;
    const playerOptions = localPlayer.options;
    const savedConfigOptions = [
      {
        value: "",
        label: savedSetupConfigs.status === "idle" ? "Loading configs" : "No saved config",
      },
      ...savedSetupConfigs.configurations.map((config) => ({
        value: fileKey(config),
        label: config.displayName,
      })),
    ];
    const hints = selectedFile?.summary;
    const inherited = (label: string, hint?: string) => {
      if (!setupConfig.savedConfig) return label;
      return hint ? `File hint · ${labelForCiv7SetupValue(hint)}` : "From saved config";
    };
    const leader = playerOptions.PlayerLeader;
    const civilization = playerOptions.PlayerCivilization;
    const difficulty = gameOptions.Difficulty;
    const gameSpeed = gameOptions.GameSpeeds;
    const catalog = setupCatalog.catalog;
    return {
      savedConfigOptions,
      leaderOptions: ensureSelectOption(
        mergeSelectOptions(
          [{ value: "", label: inherited("Leader", hints?.leader) }],
          setupCatalogOptions(catalog?.leaders)
        ),
        leader
      ),
      civilizationOptions: ensureSelectOption(
        mergeSelectOptions(
          [{ value: "", label: inherited("Civilization", hints?.civilization) }],
          setupCatalogOptions(catalog?.civilizations)
        ),
        civilization
      ),
      difficultyOptions: ensureSelectOption(
        mergeSelectOptions(
          [{ value: "", label: inherited("Difficulty", hints?.difficulty) }],
          setupCatalogOptions(catalog?.difficulties)
        ),
        difficulty
      ),
      startPositionOptions: ensureSelectOption(
        [{ value: "", label: inherited("Default") }, ...startPositions],
        setupConfig.mapOptions.StartPosition
      ),
      gameSpeedOptions: ensureSelectOption(
        mergeSelectOptions(
          [{ value: "", label: inherited("Speed", hints?.gameSpeed) }],
          setupCatalogOptions(catalog?.gameSpeeds)
        ),
        gameSpeed
      ),
    };
  }, [
    selectedFile,
    savedSetupConfigs.configurations,
    savedSetupConfigs.status,
    setupCatalog.catalog,
    setupConfig,
  ]);

  // Config precedence: the selector claims the saved file only while every
  // launch input governed by that file (setup, seeds, map size, player count) matches.
  const savedSetupConfigModified = useMemo(() => {
    if (!setupConfig.savedConfig) return false;
    if (!selectedFile) return true;
    return !studioLaunchMatchesSavedConfig({
      setupConfig,
      seed,
      gameSeed,
      mapSize: worldSettings.mapSize,
      playerCount: worldSettings.playerCount,
      savedConfig: selectedFile,
    });
  }, [gameSeed, selectedFile, seed, setupConfig, worldSettings]);

  const handleSavedSetupConfigChange = useCallback(
    (configId: string) => {
      const savedConfig = savedSetupConfigs.configurations.find(
        (config) => fileKey(config) === configId
      );
      if (!savedConfig) {
        if (configId) {
          toast("This saved setup is no longer available. Your draft is unchanged.", {
            variant: "error",
          });
          return;
        }
        setSetupConfig((current) => clearStudioSetupSavedConfig(current));
        return;
      }
      let selected: Civ7StudioSetupConfig;
      try {
        selected = studioSetupConfigFromSavedConfigFile(savedConfig);
      } catch {
        toast("This saved setup contains invalid settings. Your draft is unchanged.", {
          variant: "error",
        });
        return;
      }
      setSetupConfig(selected);
      adoptSavedSeed("Map", savedConfig.summary.mapSeed, setSeed, toast);
      adoptSavedSeed("Game", savedConfig.summary.gameSeed, setGameSeed, toast);
      const savedWorldSettings = studioSavedWorldSettingsFromConfigFile(savedConfig);
      if (
        savedWorldSettings.mapSize !== undefined ||
        savedWorldSettings.playerCount !== undefined
      ) {
        setWorldSettings((current) => ({ ...current, ...savedWorldSettings }));
      } else if (savedConfig.summary.mapSize?.trim()) {
        const size = getCiv7MapSizePreset(worldSettings.mapSize).label;
        toast(
          `Studio doesn’t support the saved map size. Your draft keeps ${size} with ${worldSettings.playerCount} players.`,
          { variant: "info", passive: true }
        );
      }
    },
    [
      savedSetupConfigs.configurations,
      setGameSeed,
      setSeed,
      setSetupConfig,
      setWorldSettings,
      toast,
      worldSettings.mapSize,
      worldSettings.playerCount,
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
        updateStudioSetupPlayerOption(current, "PlayerLeader", value || undefined)
      );
    },
    [setSetupConfig]
  );
  const handleCivilizationChange = useCallback(
    (value: string) => {
      setSetupConfig((current) =>
        updateStudioSetupPlayerOption(current, "PlayerCivilization", value || undefined)
      );
    },
    [setSetupConfig]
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

  const handleStartPositionChange = useCallback(
    (value: string) => {
      setSetupConfig((current) =>
        updateStudioSetupMapOption(current, "StartPosition", value || undefined)
      );
    },
    [setSetupConfig]
  );

  const headerSetupState = useMemo(() => deriveAppHeaderSetupState(setupConfig), [setupConfig]);

  return {
    setupControlOptions,
    headerSetupState,
    savedSetupConfigModified,
    handleSavedSetupConfigChange,
    handleLeaderChange,
    handleCivilizationChange,
    handleDifficultyChange,
    handleGameSpeedChange,
    handleStartPositionChange,
  };
}
