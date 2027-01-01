// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "./_setup";

import {
  deriveAppHeaderSetupState,
  type UseSetupControlsArgs,
  useSetupControls,
} from "@/app/hooks/useSetupControls";
import {
  type Civ7SavedSetupConfigFile,
  type Civ7StudioSetupConfig,
  studioSetupConfigFromSavedConfigFile,
} from "@/features/civ7Setup/setupConfig";

// A minimal-but-valid saved config file. `studioSetupConfigFromSavedConfigFile`
// (the same pure fn the real selection handler calls) derives the authored config
// from it — so a config derived this way is, by construction, a value-equal copy
// of the file-derived state (drift MUST be false).
const SAVED_CONFIG: Civ7SavedSetupConfigFile = {
  id: "saved-alpha",
  displayName: "Saved Alpha",
  fileName: "saved-alpha.Civ7Cfg",
  summary: {
    difficulty: "DIFFICULTY_SOVEREIGN",
    mapSize: "MAPSIZE_SMALL",
    playerCount: 6,
    mapSeed: 123,
    gameSeed: 456,
  },
  gameOptions: { Difficulty: "DIFFICULTY_SOVEREIGN", GameSpeeds: "GAMESPEED_STANDARD" },
  mapOptions: {},
  playerOptions: [
    {
      playerId: 0,
      options: {
        PlayerLeader: "LEADER_HARRIET_TUBMAN",
        PlayerCivilization: "CIVILIZATION_AMERICA",
      },
    },
  ],
};

function makeArgs(over: Partial<UseSetupControlsArgs> = {}): UseSetupControlsArgs {
  return {
    setupConfig: studioSetupConfigFromSavedConfigFile(SAVED_CONFIG),
    seed: "123",
    gameSeed: "456",
    worldSettings: { mapSize: "MAPSIZE_SMALL", playerCount: 6, resources: "balanced" },
    setSetupConfig: vi.fn(),
    setSeed: vi.fn(),
    setGameSeed: vi.fn(),
    setWorldSettings: vi.fn(),
    savedSetupConfigs: { status: "ok", configurations: [SAVED_CONFIG] },
    setupCatalog: { status: "idle" },
    toast: vi.fn(),
    ...over,
  };
}

function setup(over: Partial<UseSetupControlsArgs> = {}) {
  const props = makeArgs(over);
  const { result, rerender, unmount } = renderHook(
    (p: UseSetupControlsArgs) => useSetupControls(p),
    { initialProps: props }
  );
  return { result, rerender, props, unmount };
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("useSetupControls — SC-4 (complete saved-launch exactness)", () => {
  it("selects the exact saved file when two display names share a slug", () => {
    const other = { ...SAVED_CONFIG, displayName: "Saved-Alpha", fileName: "Saved-Alpha.Civ7Cfg" };
    const { result, props } = setup({
      savedSetupConfigs: { status: "ok", configurations: [other, SAVED_CONFIG] },
    });
    expect(result.current.setupControlOptions.difficultyOptions[0]).toEqual({
      value: "",
      label: "File hint · Sovereign",
    });
    const rows = result.current.setupControlOptions.savedConfigOptions;
    expect(rows[1]?.value).not.toBe(rows[2]?.value);
    expect(result.current.headerSetupState.savedConfig?.id).toBe(rows[2]?.value);
    act(() => result.current.handleSavedSetupConfigChange(rows[1]!.value));
    expect(props.setSetupConfig).toHaveBeenCalledWith({
      savedConfig: { id: other.id, fileName: other.fileName, displayName: other.displayName },
      gameOptions: {},
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: {} }],
    });
  });

  it("preserves all edits if the selected setup is stale or invalid", () => {
    const invalid = {
      ...SAVED_CONFIG,
      playerOptions: [...SAVED_CONFIG.playerOptions, ...SAVED_CONFIG.playerOptions],
    };
    const { result, props } = setup({
      savedSetupConfigs: { status: "ok", configurations: [invalid] },
    });
    expect(result.current.savedSetupConfigModified).toBe(true);
    for (const id of ["missing", result.current.setupControlOptions.savedConfigOptions[1]!.value])
      act(() => result.current.handleSavedSetupConfigChange(id));
    expect(props.setSetupConfig).not.toHaveBeenCalled();
    expect(props.setSeed).not.toHaveBeenCalled();
    expect(props.setGameSeed).not.toHaveBeenCalled();
    expect(props.setWorldSettings).not.toHaveBeenCalled();
    expect(props.toast).toHaveBeenCalledTimes(2);
  });

  it("explains which draft settings remain when the saved size is unsupported", () => {
    const saved = {
      ...SAVED_CONFIG,
      summary: { ...SAVED_CONFIG.summary, mapSize: "MAPSIZE_MASSIVE", playerCount: 11 },
    };
    const { result, props } = setup({
      worldSettings: { mapSize: "MAPSIZE_LARGE", playerCount: 8, resources: "strategic" },
      savedSetupConfigs: { status: "ok", configurations: [saved] },
    });
    act(() =>
      result.current.handleSavedSetupConfigChange(
        result.current.setupControlOptions.savedConfigOptions[1]!.value
      )
    );
    expect(props.setWorldSettings).not.toHaveBeenCalled();
    expect(props.setSetupConfig).toHaveBeenCalledWith(studioSetupConfigFromSavedConfigFile(saved));
    expect(props.setSeed).toHaveBeenCalledWith("123");
    expect(props.setGameSeed).toHaveBeenCalledWith("456");
    expect(result.current.savedSetupConfigModified).toBe(true);
    expect(props.toast).toHaveBeenCalledOnce();
    expect(props.toast).toHaveBeenCalledWith(
      "Studio doesn’t support the saved map size. Your draft keeps Large with 8 players.",
      { variant: "info", passive: true }
    );
  });

  it("adopts exact saved seeds, map size, and player count", () => {
    const setSeed = vi.fn();
    const setGameSeed = vi.fn();
    const setWorldSettings = vi.fn();
    const { result, props } = setup({ setSeed, setGameSeed, setWorldSettings });

    act(() =>
      result.current.handleSavedSetupConfigChange(
        result.current.setupControlOptions.savedConfigOptions[1]!.value
      )
    );

    expect(setSeed).toHaveBeenCalledWith("123");
    expect(setGameSeed).toHaveBeenCalledWith("456");
    expect(props.toast).not.toHaveBeenCalled();
    expect(setWorldSettings).toHaveBeenCalledOnce();
    expect(
      setWorldSettings.mock.calls[0]?.[0]({
        mapSize: "MAPSIZE_HUGE",
        playerCount: 10,
        resources: "strategic",
      })
    ).toEqual({
      mapSize: "MAPSIZE_SMALL",
      playerCount: 6,
      resources: "strategic",
    });
  });

  it("savedSetupConfigModified is false when the authored setup equals the selected saved config (even though it is a fresh-reference object)", () => {
    // The authored config is derived from the file via the SAME pure fn the real
    // selection handler uses — a brand-new object reference each render. Value
    // equality ⇒ no drift. An object-identity comparison would see distinct
    // references and spuriously report drift here (the falsifier).
    const { result } = setup({ setupConfig: studioSetupConfigFromSavedConfigFile(SAVED_CONFIG) });
    expect(result.current.savedSetupConfigModified).toBe(false);
  });

  it("treats matching negative saved seeds as exact and adopts both independently", () => {
    const savedConfig = {
      ...SAVED_CONFIG,
      id: "saved-negative-seeds",
      summary: { ...SAVED_CONFIG.summary, mapSeed: -123, gameSeed: -456 },
    };
    const setSeed = vi.fn();
    const setGameSeed = vi.fn();
    const { result } = setup({
      setupConfig: studioSetupConfigFromSavedConfigFile(savedConfig),
      seed: "-123",
      gameSeed: "-456",
      savedSetupConfigs: { status: "ok", configurations: [savedConfig] },
      setSeed,
      setGameSeed,
    });

    expect(result.current.savedSetupConfigModified).toBe(false);
    act(() =>
      result.current.handleSavedSetupConfigChange(
        result.current.setupControlOptions.savedConfigOptions[1]!.value
      )
    );
    expect(setSeed).toHaveBeenCalledWith("-123");
    expect(setGameSeed).toHaveBeenCalledWith("-456");
  });

  it("marks only map-seed drift as modified", () => {
    const { result } = setup({ seed: "124" });
    expect(result.current.savedSetupConfigModified).toBe(true);
  });

  it("marks only game-seed drift as modified", () => {
    const { result } = setup({ gameSeed: "457" });
    expect(result.current.savedSetupConfigModified).toBe(true);
  });

  it("marks map-size and player-count drift as modified", () => {
    expect(
      setup({
        worldSettings: { mapSize: "MAPSIZE_HUGE", playerCount: 6, resources: "balanced" },
      }).result.current.savedSetupConfigModified
    ).toBe(true);
    expect(
      setup({
        worldSettings: { mapSize: "MAPSIZE_SMALL", playerCount: 8, resources: "balanced" },
      }).result.current.savedSetupConfigModified
    ).toBe(true);
  });

  it("fails closed when the saved file cannot prove player count", () => {
    const { playerCount: _playerCount, ...summary } = SAVED_CONFIG.summary;
    const incomplete = { ...SAVED_CONFIG, id: "saved-no-player-count", summary };
    const { result } = setup({
      setupConfig: studioSetupConfigFromSavedConfigFile(incomplete),
      savedSetupConfigs: { status: "ok", configurations: [incomplete] },
    });

    expect(result.current.savedSetupConfigModified).toBe(true);
  });

  it("fails closed when saved seed evidence is missing or invalid", () => {
    const withoutSeeds = { ...SAVED_CONFIG, summary: { difficulty: "DIFFICULTY_SOVEREIGN" } };
    const invalidSeeds = {
      ...SAVED_CONFIG,
      id: "saved-invalid-seeds",
      summary: { ...SAVED_CONFIG.summary, mapSeed: -2_147_483_649 },
    };
    const missing = setup({
      setupConfig: studioSetupConfigFromSavedConfigFile(withoutSeeds),
      savedSetupConfigs: { status: "ok", configurations: [withoutSeeds] },
    });
    const invalid = setup({
      setupConfig: studioSetupConfigFromSavedConfigFile(invalidSeeds),
      savedSetupConfigs: { status: "ok", configurations: [invalidSeeds] },
    });

    expect(missing.result.current.savedSetupConfigModified).toBe(true);
    expect(invalid.result.current.savedSetupConfigModified).toBe(true);
  });

  it("leaves an invalid saved seed unadopted and keeps the selected launch modified", () => {
    const invalid = {
      ...SAVED_CONFIG,
      id: "saved-invalid-game-seed",
      summary: { ...SAVED_CONFIG.summary, gameSeed: -2_147_483_649 },
    };
    const setSeed = vi.fn();
    const setGameSeed = vi.fn();
    const toast = vi.fn();
    const { result } = setup({
      setupConfig: studioSetupConfigFromSavedConfigFile(invalid),
      savedSetupConfigs: { status: "ok", configurations: [invalid] },
      setSeed,
      setGameSeed,
      toast,
    });

    act(() =>
      result.current.handleSavedSetupConfigChange(
        result.current.setupControlOptions.savedConfigOptions[1]!.value
      )
    );

    expect(setSeed).toHaveBeenCalledWith("123");
    expect(setGameSeed).not.toHaveBeenCalled();
    expect(result.current.savedSetupConfigModified).toBe(true);
    expect(toast).toHaveBeenCalledWith(expect.stringContaining("game seed ignored"), {
      variant: "info",
    });
  });

  it("savedSetupConfigModified flips to true after editing a setup value", () => {
    // Simulate an edit replacing one game-option value. The config still claims
    // the saved id, but its VALUE now differs from the file ⇒ drift (header → Custom).
    const derived = studioSetupConfigFromSavedConfigFile(SAVED_CONFIG);
    const drifted: Civ7StudioSetupConfig = {
      ...derived,
      gameOptions: { ...derived.gameOptions, Difficulty: "DIFFICULTY_DEITY" },
    };
    const { result } = setup({ setupConfig: drifted });
    expect(result.current.savedSetupConfigModified).toBe(true);
  });

  it("savedSetupConfigModified is false when no saved config is selected", () => {
    const derived = studioSetupConfigFromSavedConfigFile(SAVED_CONFIG);
    const noSelection: Civ7StudioSetupConfig = { ...derived, savedConfig: undefined };
    const { result } = setup({ setupConfig: noSelection });
    expect(result.current.savedSetupConfigModified).toBe(false);
  });
});

describe("useSetupControls — E4a header view-model + setup intents (the container half)", () => {
  it("shows saved choices as inherited until the author sets an override", () => {
    expect(deriveAppHeaderSetupState(studioSetupConfigFromSavedConfigFile(SAVED_CONFIG))).toEqual({
      savedConfig: {
        id: JSON.stringify(["saved-alpha", "saved-alpha.Civ7Cfg", "Saved Alpha"]),
        displayName: "Saved Alpha",
      },
      leaderId: "",
      civilizationId: "",
      difficultyId: "",
      gameSpeedId: "",
    });
  });

  it("deriveAppHeaderSetupState does not infer game difficulty from player difficulty", () => {
    const playerOnlyDifficulty: Civ7StudioSetupConfig = {
      gameOptions: {},
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: { PlayerDifficulty: "DIFFICULTY_KING" } }],
    };
    expect(deriveAppHeaderSetupState(playerOnlyDifficulty)).toEqual({
      savedConfig: null,
      leaderId: "",
      civilizationId: "",
      difficultyId: "",
      gameSpeedId: "",
    });

    const { result } = setup({ setupConfig: playerOnlyDifficulty });
    expect(result.current.setupControlOptions.difficultyOptions).toEqual([
      { value: "", label: "Difficulty" },
    ]);
  });

  it("headerSetupState is the derived projection of the threaded-in config", () => {
    const config = studioSetupConfigFromSavedConfigFile(SAVED_CONFIG);
    const { result } = setup({ setupConfig: config });
    expect(result.current.headerSetupState).toEqual(deriveAppHeaderSetupState(config));
  });

  // Each intent updates via the functional setter off the CURRENT config —
  // assert by applying the queued updater to a base config and comparing
  // against the pure-helper composition the deleted component performed.
  function applyIntent(
    invoke: (r: ReturnType<typeof setup>["result"]) => void,
    base: Civ7StudioSetupConfig,
    over: Partial<UseSetupControlsArgs> = {}
  ): Civ7StudioSetupConfig {
    const setSetupConfig = vi.fn<UseSetupControlsArgs["setSetupConfig"]>();
    const harness = setup({ ...over, setupConfig: base, setSetupConfig });
    invoke(harness.result);
    expect(setSetupConfig).toHaveBeenCalledTimes(1);
    const updater = setSetupConfig.mock.calls[0]?.[0];
    expect(updater).toBeTypeOf("function");
    if (typeof updater !== "function") {
      throw new Error("Setup control intent must update from the current authored config");
    }
    return updater(base);
  }

  it("edits one map choice alongside saved game and player edits", () => {
    const original = studioSetupConfigFromSavedConfigFile(SAVED_CONFIG);
    const game = applyIntent((r) => r.current.handleDifficultyChange("DIFFICULTY_DEITY"), original);
    const player = applyIntent((r) => r.current.handleLeaderChange("LEADER_AMINA"), game);
    const result = applyIntent(
      (r) => r.current.handleStartPositionChange("START_POSITION_BALANCED"),
      player
    );
    expect(result).toEqual({ ...player, mapOptions: { StartPosition: "START_POSITION_BALANCED" } });
    expect(result.savedConfig).toEqual(original.savedConfig);
    expect(applyIntent((r) => r.current.handleStartPositionChange(""), result)).toEqual(player);
  });

  it("handleDifficultyChange updates game difficulty and preserves explicit player difficulty", () => {
    const derived = studioSetupConfigFromSavedConfigFile(SAVED_CONFIG);
    const base: Civ7StudioSetupConfig = {
      ...derived,
      playerOptions: derived.playerOptions.map((player) => ({
        ...player,
        options: { ...player.options, PlayerDifficulty: "DIFFICULTY_KING" },
      })),
    };
    const next = applyIntent((r) => r.current.handleDifficultyChange("DIFFICULTY_DEITY"), base);
    expect(next.gameOptions.Difficulty).toBe("DIFFICULTY_DEITY");
    expect(next.playerOptions[0]?.options.PlayerDifficulty).toBe("DIFFICULTY_KING");
  });

  it("handleDifficultyChange('') clears only game difficulty", () => {
    const base: Civ7StudioSetupConfig = {
      gameOptions: { Difficulty: "DIFFICULTY_DEITY" },
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: { PlayerDifficulty: "DIFFICULTY_DEITY" } }],
    };
    const next = applyIntent((r) => r.current.handleDifficultyChange(""), base);
    expect(next.gameOptions.Difficulty).toBeUndefined();
    expect(next.playerOptions[0]?.options.PlayerDifficulty).toBe("DIFFICULTY_DEITY");
  });

  it("leader/civ/speed intents set the single key ('' clears)", () => {
    const base = studioSetupConfigFromSavedConfigFile(SAVED_CONFIG);
    expect(
      applyIntent((r) => r.current.handleLeaderChange("LEADER_AMINA"), base).playerOptions[0]
        ?.options.PlayerLeader
    ).toBe("LEADER_AMINA");
    expect(
      applyIntent((r) => r.current.handleCivilizationChange(""), base).playerOptions[0]?.options
        .PlayerCivilization
    ).toBeUndefined();
    expect(
      applyIntent((r) => r.current.handleGameSpeedChange("GAMESPEED_ONLINE"), base).gameOptions
        .GameSpeeds
    ).toBe("GAMESPEED_ONLINE");
  });

  it("edits the authored player without borrowing another slot's options", () => {
    const base: Civ7StudioSetupConfig = {
      gameOptions: {},
      mapOptions: {},
      playerOptions: [
        { playerId: 3, options: { PlayerLeader: "LEADER_ASHOKA" } },
        { playerId: 0, options: { PlayerLeader: "LEADER_HARRIET_TUBMAN" } },
      ],
    };
    const { result } = setup({ setupConfig: base });
    expect(result.current.setupControlOptions.leaderOptions).toContainEqual(
      expect.objectContaining({ value: "LEADER_HARRIET_TUBMAN" })
    );
    expect(result.current.setupControlOptions.leaderOptions).not.toContainEqual(
      expect.objectContaining({ value: "LEADER_ASHOKA" })
    );
    const changed = applyIntent((r) => r.current.handleLeaderChange("LEADER_AMINA"), base);
    expect(changed.playerOptions.find((p) => p.playerId === 3)).toEqual(base.playerOptions[0]);
    expect(changed.playerOptions.find((p) => p.playerId === 0)?.options.PlayerLeader).toBe(
      "LEADER_AMINA"
    );
  });
});
