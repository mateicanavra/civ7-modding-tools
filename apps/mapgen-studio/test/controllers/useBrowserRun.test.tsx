// @vitest-environment jsdom

import type { PipelineConfig } from "@civ7/mapgen-studio-ui/types";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "./_setup";

vi.mock("@/features/civ7Setup/seedPolicy", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/civ7Setup/seedPolicy")>();
  return { ...actual, randomCiv7StudioSeed: vi.fn(() => "456") };
});

import { type UseBrowserRunArgs, useBrowserRun } from "@/app/hooks/useBrowserRun";
import {
  createDefaultCiv7StudioSetupConfig,
  hasStudioSetupOptions,
} from "@/features/civ7Setup/setupConfig";
import { STUDIO_AUTHORING_STATE_KEY } from "@/features/studioState/persistence";
import { getRecipeArtifacts } from "@/recipes/catalog";
import { useAuthoringStore } from "@/stores/authoringStore";
import { useRunStore } from "@/stores/runStore";
import { useViewStore } from "@/stores/viewStore";

const recipeId = "standard";
const canonicalConfig = getRecipeArtifacts(recipeId).defaultCanonicalConfig;

const previewSetup = {
  mapId: canonicalConfig.id,
  gameSeed: 789,
  playerIds: [0, 1, 2, 3, 4, 5],
  hasOptionOverrides: false,
};

function resetStores() {
  useAuthoringStore.setState({
    worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6, resources: "balanced" },
    seed: "123",
    gameSeed: "789",
    invalidGameSeed: null,
    setupConfig: {
      gameOptions: {},
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: {} }],
    },
    canonicalConfig,
    authoringRevision: 0,
    manualPreviewRevision: null,
    setupBeforeClear: null,
  });
  useViewStore.setState({ configEditingEnabled: true });
  useRunStore.setState({ lastRunSnapshot: null });
}

function setup(over: Partial<UseBrowserRunArgs> = {}) {
  const runnerActions = { start: vi.fn(), cancel: vi.fn(), clearError: vi.fn() };
  const props: UseBrowserRunArgs = {
    runnerActions,
    browserStatus: "idle",
    viz: {
      selectedStepId: null,
      selectedLayerKey: null,
      clearStream: vi.fn(),
      setSelectedStepId: vi.fn(),
      setSelectedLayerKey: vi.fn(),
    },
    runInGameRunning: false,
    saveDeployRunning: false,
    toast: vi.fn(),
    setLocalError: vi.fn(),
    ...over,
  };
  const view = renderHook((current: UseBrowserRunArgs) => useBrowserRun(current), {
    initialProps: props,
  });
  return { ...view, props, runnerActions };
}

beforeEach(resetStores);
afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("useBrowserRun revision state", () => {
  it("runs the current pipeline config and records the observed authoring values", () => {
    const { result, runnerActions } = setup();

    act(() => result.current.triggerRun());

    expect(runnerActions.start).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalConfig,
        initialSetup: expect.objectContaining({
          mapSeed: 123,
          gameSeed: 789,
          aliveMajorPlayerIds: [0, 1, 2, 3, 4, 5],
          options: {
            map: {},
            game: {},
            player: [0, 1, 2, 3, 4, 5].map((playerId) => ({ playerId, options: {} })),
          },
        }),
      })
    );
    const snapshot = useRunStore.getState().lastRunSnapshot;
    expect(snapshot).toEqual({
      authoringRevision: 0,
      seed: "123",
      ...previewSetup,
      worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6, resources: "balanced" },
    });
    expect(snapshot).not.toHaveProperty("pipelineConfig");
    expect(snapshot).not.toHaveProperty("recipeSettings");
  });

  it("keeps browser-run history stable after later authoring edits", () => {
    const { result } = setup();
    act(() => result.current.triggerRun());

    act(() => {
      useAuthoringStore.getState().setSeed("789");
      useAuthoringStore.getState().setWorldSettings({
        mapSize: "MAPSIZE_HUGE",
        playerCount: 10,
        resources: "strategic",
      });
    });

    expect(useRunStore.getState().lastRunSnapshot).toEqual({
      authoringRevision: 0,
      seed: "123",
      ...previewSetup,
      worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6, resources: "balanced" },
    });
  });

  it("distinguishes identical map controls by admitted game seed and invalidates a same-ID replacement", () => {
    const { result, runnerActions, rerender, props } = setup();
    const { triggerRun, reroll } = result.current;
    act(() => {
      useAuthoringStore.getState().setSeed("-00456");
      useAuthoringStore.getState().setGameSeed("123");
      triggerRun();
    });
    expect(useRunStore.getState().lastRunSnapshot).toMatchObject({
      ...previewSetup,
      seed: "-456",
      gameSeed: 123,
    });
    rerender({ ...props, browserStatus: "finished" });
    expect(result.current.isDirty).toBe(false);
    act(() => useAuthoringStore.getState().setGameSeed("789"));
    expect(result.current.isDirty).toBe(true);
    act(triggerRun);
    expect(useRunStore.getState().lastRunSnapshot).toMatchObject({ ...previewSetup, seed: "-456" });
    expect(runnerActions.start).toHaveBeenLastCalledWith(
      expect.objectContaining({
        initialSetup: expect.objectContaining({ mapSeed: -456, gameSeed: 789 }),
      })
    );
    expect(result.current.isDirty).toBe(false);
    act(() =>
      useAuthoringStore
        .getState()
        .installCanonicalConfig({ ...canonicalConfig, name: "Replacement" })
    );
    expect(result.current.isDirty).toBe(true);
    act(() => {
      useAuthoringStore.getState().setGameSeed("-7");
      reroll();
    });
    expect(runnerActions.start).toHaveBeenLastCalledWith(
      expect.objectContaining({
        initialSetup: expect.objectContaining({ mapSeed: 456, gameSeed: -7 }),
      })
    );
    expect(useRunStore.getState().lastRunSnapshot).toMatchObject({
      ...previewSetup,
      seed: "456",
      gameSeed: -7,
    });
    expect(result.current.isDirty).toBe(false);
  });

  it.each([
    { mapOptions: { StartPosition: "START_POSITION_STANDARD" } },
    { gameOptions: { NoCivUnlocks: false } },
    { playerOptions: [{ playerId: 2, options: { PlayerTeam: 0 } }] },
  ])("marks populated options as unsupported by diagnostics dump %o", (options) => {
    const { result } = setup();
    act(() => result.current.triggerRun());
    act(() =>
      useAuthoringStore.getState().setSetupConfig((current) => ({ ...current, ...options }))
    );
    expect(result.current.isDirty).toBe(true);
    act(() => result.current.triggerRun());
    expect(useRunStore.getState().lastRunSnapshot?.hasOptionOverrides).toBe(true);
  });

  it("materializes the browser roster from player count rather than sparse overrides", () => {
    useAuthoringStore.setState({
      setupConfig: {
        gameOptions: {},
        mapOptions: {},
        playerOptions: [
          { playerId: 2, options: {} },
          { playerId: 4, options: {} },
        ],
      },
    });
    const { result, runnerActions } = setup();

    act(() => result.current.triggerRun());

    expect(runnerActions.start).toHaveBeenCalledWith(
      expect.objectContaining({
        initialSetup: expect.objectContaining({ aliveMajorPlayerIds: [0, 1, 2, 3, 4, 5] }),
      })
    );
  });

  it("fails closed when a player override targets outside the simulated roster", () => {
    useAuthoringStore.setState({
      setupConfig: {
        gameOptions: {},
        mapOptions: {},
        playerOptions: [{ playerId: 7, options: {} }],
      },
    });
    const { result, runnerActions, props } = setup();

    act(() => result.current.triggerRun());

    expect(runnerActions.start).not.toHaveBeenCalled();
    expect(useRunStore.getState().lastRunSnapshot).toBeNull();
    expect(props.setLocalError).toHaveBeenCalledWith(
      "Browser run failed: player setup overrides must target the requested player slots."
    );
    expect(props.toast).toHaveBeenCalledWith(
      "Browser run failed: player setup overrides must target the requested player slots.",
      { variant: "error" }
    );
  });

  it("marks authoring dirty after a store-owned authoring edit", () => {
    const { result, rerender, props } = setup();
    expect(result.current.isDirty).toBe(true);

    act(() => result.current.triggerRun());
    rerender({ ...props, browserStatus: "finished" });
    expect(result.current.isDirty).toBe(false);

    act(() => useAuthoringStore.getState().setSeed("456"));
    expect(result.current.isDirty).toBe(true);
  });

  it("treats the config editing lock as UI state, not config or run authority", () => {
    const { result, runnerActions, rerender, props } = setup();

    act(() => useViewStore.getState().setConfigEditingEnabled(false));
    expect(useAuthoringStore.getState().authoringRevision).toBe(0);

    act(() => result.current.triggerRun());

    expect(runnerActions.start).toHaveBeenCalledTimes(1);
    rerender({ ...props, browserStatus: "finished" });
    expect(result.current.isDirty).toBe(false);
  });

  it("rejects an invalid pipeline config before starting the worker", () => {
    useAuthoringStore.setState({
      canonicalConfig: { ...canonicalConfig, config: { invalid: true } as PipelineConfig },
    });
    const { result, runnerActions, props } = setup();

    act(() => result.current.triggerRun());

    expect(runnerActions.start).not.toHaveBeenCalled();
    expect(useRunStore.getState().lastRunSnapshot).toBeNull();
    expect(props.toast).toHaveBeenCalledWith(
      "Browser run failed: config is invalid for this recipe.",
      { variant: "error" }
    );
  });

  it("rerolls to one persisted seed and revision with Auto-run disabled", () => {
    const { result, runnerActions } = setup();
    const stored = (): unknown =>
      JSON.parse(jsdom.window.localStorage.getItem(STUDIO_AUTHORING_STATE_KEY) ?? "null");
    expect(stored()).toMatchObject({ seed: "123", gameSeed: "789" });

    act(() => result.current.reroll());

    expect(stored()).toMatchObject({ seed: "456", gameSeed: "789" });
    const authored = useAuthoringStore.getState();
    expect(authored.seed).toBe("456");
    expect(authored.gameSeed).toBe("789");
    expect(authored.authoringRevision).toBe(1);
    expect(useRunStore.getState().lastRunSnapshot).toEqual({
      authoringRevision: 1,
      seed: "456",
      ...previewSetup,
      worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6, resources: "balanced" },
    });
    expect(runnerActions.start).toHaveBeenCalledTimes(1);
    expect(runnerActions.start).toHaveBeenCalledWith(
      expect.objectContaining({ initialSetup: expect.objectContaining({ mapSeed: 456 }) })
    );
  });

  it("reconciles an Auto-run reroll through terminal state without starting again", () => {
    vi.useFakeTimers();
    const { result, rerender, props, runnerActions } = setup();

    act(() => result.current.triggerRun());
    runnerActions.start.mockClear();
    act(() => result.current.setAutoRunEnabled(true));

    act(() => result.current.reroll());
    expect(runnerActions.start).toHaveBeenCalledTimes(1);
    expect(useRunStore.getState().lastRunSnapshot).toEqual({
      authoringRevision: useAuthoringStore.getState().authoringRevision,
      seed: "456",
      ...previewSetup,
      worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6, resources: "balanced" },
    });

    rerender({ ...props, browserStatus: "running" });
    rerender({ ...props, browserStatus: "finished" });
    act(() => vi.runAllTimers());

    expect(runnerActions.start).toHaveBeenCalledTimes(1);
  });

  it("clears only setup and restores it without replaying saved seeds or replacing the project", () => {
    const state = useAuthoringStore.getState;
    const saved = {
      savedConfig: {
        id: "saved-alpha",
        displayName: "Saved Alpha",
        fileName: "saved-alpha.Civ7Cfg",
      },
      mapScript: "{swooper-maps}/maps/swooper-earthlike.js",
      gameOptions: { Difficulty: "DIFFICULTY_SOVEREIGN" },
      mapOptions: { StartPosition: "START_POSITION_STANDARD" },
      playerOptions: [{ playerId: 3, options: { PlayerLeader: "LEADER_AMINA" } }],
    };
    state().installCanonicalConfig(canonicalConfig, canonicalConfig);
    state().setSetupConfig(saved);
    state().setSeed("-");
    state().editGameSeed("-");
    const before = state();
    state().clearSetupOptions(saved);
    const cleared = state();
    expect(cleared.setupConfig).toEqual(createDefaultCiv7StudioSetupConfig());
    expect(hasStudioSetupOptions(cleared.setupConfig)).toBe(false);
    for (const key of [
      "seed",
      "gameSeed",
      "invalidGameSeed",
      "canonicalConfig",
      "projectCopy",
      "baselineConfig",
      "startingCopy",
      "documentGeneration",
      "worldSettings",
    ] as const) {
      expect(cleared[key]).toBe(before[key]);
    }
    state().setSeed("-002");
    state().editGameSeed("-005");
    state().setWorldSettings({ ...before.worldSettings, playerCount: 4 });
    state().undoClearSetupOptions(cleared.setupConfig);
    expect(state().setupConfig).toBe(saved);
    expect(state()).toMatchObject({
      seed: "-002",
      gameSeed: "-005",
      worldSettings: { playerCount: 4 },
      setupBeforeClear: null,
    });
    expect(JSON.parse(localStorage.getItem(STUDIO_AUTHORING_STATE_KEY)!)).not.toHaveProperty(
      "setupBeforeClear"
    );
  });

  it("rejects stale Clear and Undo after a setup edit or a document replacement", () => {
    const state = useAuthoringStore.getState;
    const custom = {
      ...createDefaultCiv7StudioSetupConfig(),
      mapOptions: { StartPosition: "START_POSITION_STANDARD" },
    };
    const later = { ...custom, gameOptions: { GameSpeeds: "GAMESPEED_STANDARD" } };
    state().setSetupConfig(custom);
    state().clearSetupOptions(custom);
    const cleared = state().setupConfig;
    state().setSetupConfig(later);
    const edited = state();
    state().undoClearSetupOptions(cleared);
    state().clearSetupOptions(custom);
    expect(state()).toBe(edited);
    expect(state().setupBeforeClear).toBeNull();
    state().clearSetupOptions(later);
    const again = state().setupConfig;
    state().undoClearSetupOptions(cleared);
    expect(state().setupConfig).toBe(again);
    state().installCanonicalConfig(canonicalConfig);
    state().undoClearSetupOptions(again);
    expect(state().setupConfig).toBe(again);
    expect(state().setupBeforeClear).toBeNull();
  });

  it.each(["error", "idle"] as const)(
    "keeps a reroll editable after %s until an explicit retry finishes",
    (terminal) => {
      vi.useFakeTimers();
      const { result, runnerActions, props, rerender } = setup();
      act(() => result.current.triggerRun());
      rerender({ ...props, browserStatus: "finished" });
      expect(result.current.completedRun?.seed).toBe("123");
      act(() => result.current.setAutoRunEnabled(true));
      act(() => useAuthoringStore.getState().setSeed("77"));
      act(() => result.current.reroll());
      rerender({ ...props, browserStatus: "running" });
      expect(result.current.completedRun).toBeNull();
      rerender({ ...props, browserStatus: terminal });
      act(() => vi.runAllTimers());
      expect(result.current.isDirty).toBe(true);
      expect(result.current.completedRun).toBeNull();
      expect(runnerActions.start).toHaveBeenCalledTimes(2);
      expect(useAuthoringStore.getState()).toMatchObject({ seed: "456", gameSeed: "789" });

      act(() => result.current.triggerRun());
      expect(runnerActions.start).toHaveBeenCalledTimes(3);
      expect(runnerActions.start.mock.calls[2]).toEqual(runnerActions.start.mock.calls[1]);
      rerender({ ...props, browserStatus: "finished" });
      expect(result.current.completedRun).toMatchObject({ seed: "456", gameSeed: 789 });
      expect(result.current.isDirty).toBe(false);
    }
  );

  it("keeps Clear and Undo out of both queued and debounced Auto-run", () => {
    vi.useFakeTimers();
    const { result, runnerActions, props, rerender } = setup();
    const state = useAuthoringStore.getState;
    act(() => result.current.triggerRun());
    const snapshot = useRunStore.getState().lastRunSnapshot;
    runnerActions.start.mockClear();
    act(() => result.current.setAutoRunEnabled(true));
    act(() =>
      state().setSetupConfig({
        ...state().setupConfig,
        gameOptions: { GameSpeeds: "GAMESPEED_STANDARD" },
      })
    );
    act(() => state().clearSetupOptions(state().setupConfig));
    act(() => vi.runAllTimers());
    expect(runnerActions.start).not.toHaveBeenCalled();
    rerender({ ...props, browserStatus: "running" });
    act(() => state().setSeed("456"));
    act(() => state().undoClearSetupOptions(state().setupConfig));
    rerender(props);
    act(() => vi.runAllTimers());
    expect(runnerActions.start).not.toHaveBeenCalled();
    expect(useRunStore.getState().lastRunSnapshot).toBe(snapshot);
    expect(result.current.isDirty).toBe(true);
    act(() => state().setSeed("654"));
    act(() => vi.advanceTimersByTime(300));
    expect(runnerActions.start).toHaveBeenCalledTimes(1);
  });

  it("keeps ordinary authoring edits on the debounced Auto-run path", () => {
    vi.useFakeTimers();
    const { result, runnerActions } = setup();

    act(() => result.current.triggerRun());
    runnerActions.start.mockClear();
    act(() => result.current.setAutoRunEnabled(true));
    act(() => useAuthoringStore.getState().setSeed("789"));

    act(() => vi.advanceTimersByTime(299));
    expect(runnerActions.start).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(runnerActions.start).toHaveBeenCalledTimes(1);
    expect(runnerActions.start).toHaveBeenCalledWith(
      expect.objectContaining({ initialSetup: expect.objectContaining({ mapSeed: 789 }) })
    );
  });

  it("refuses reroll while another Studio operation is running", () => {
    const { result, runnerActions, props } = setup({ runInGameRunning: true });

    act(() => result.current.reroll());

    expect(useAuthoringStore.getState().seed).toBe("123");
    expect(useAuthoringStore.getState().gameSeed).toBe("789");
    expect(useAuthoringStore.getState().authoringRevision).toBe(0);
    expect(runnerActions.start).not.toHaveBeenCalled();
    expect(props.toast).toHaveBeenCalledWith(
      "Finish the current Studio operation before rerolling.",
      { variant: "info" }
    );
  });

  it.each(["", "-", "2.5", "-2147483649", "2147483648"])(
    "pauses every preview while editing %j and persists unrelated edits",
    (text) => {
      vi.useFakeTimers();
      const { result, runnerActions, props, rerender } = setup();
      const { triggerRun, reroll } = result.current;
      const { editGameSeed, setSeed, setCanonicalConfig } = useAuthoringStore.getState();
      act(triggerRun);
      runnerActions.start.mockClear();
      act(() => result.current.setAutoRunEnabled(true));
      act(() => {
        editGameSeed(text);
        setSeed("-456");
        setCanonicalConfig({ ...canonicalConfig, name: "Unsaved changes" });
        triggerRun();
        reroll();
      });
      act(() => vi.advanceTimersByTime(500));
      expect(result.current.isDirty).toBe(true);
      expect(runnerActions.start).not.toHaveBeenCalled();
      expect(useAuthoringStore.getState()).toMatchObject({ invalidGameSeed: text, seed: "-456" });
      const persisted = JSON.parse(
        jsdom.window.localStorage.getItem(STUDIO_AUTHORING_STATE_KEY) ?? "null"
      );
      expect(persisted).toMatchObject({
        seed: "-456",
        gameSeed: "789",
        canonicalConfig: { name: "Unsaved changes" },
      });
      expect(persisted).not.toHaveProperty("invalidGameSeed");
      act(() => editGameSeed("-2147483648"));
      act(() => vi.advanceTimersByTime(300));
      expect(runnerActions.start).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          initialSetup: expect.objectContaining({ gameSeed: -2147483648, mapSeed: -456 }),
        })
      );
      rerender({ ...props, browserStatus: "finished" });
      expect(result.current.isDirty).toBe(false);
    }
  );

  it("keeps the edited game seed through a map reroll and clears incomplete text on setup replacement", () => {
    const { result, runnerActions } = setup();
    const { editGameSeed, setGameSeed } = useAuthoringStore.getState();
    act(() => editGameSeed("2147483647"));
    act(() => result.current.reroll());
    expect(runnerActions.start).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        initialSetup: expect.objectContaining({ mapSeed: 456, gameSeed: 2147483647 }),
      })
    );
    act(() => editGameSeed("-"));
    act(() => setGameSeed("123"));
    expect(useAuthoringStore.getState()).toMatchObject({ gameSeed: "123", invalidGameSeed: null });
  });

  it("refuses invalid game-seed updates without changing value or revision", () => {
    act(() => useAuthoringStore.getState().setGameSeed("-2147483649"));
    expect(useAuthoringStore.getState().gameSeed).toBe("789");
    expect(useAuthoringStore.getState().authoringRevision).toBe(0);

    act(() => useAuthoringStore.getState().setGameSeed(() => "not-a-seed"));
    expect(useAuthoringStore.getState().gameSeed).toBe("789");
    expect(useAuthoringStore.getState().authoringRevision).toBe(0);
  });
});
