// @vitest-environment jsdom

import { createORPCErrorFromJson } from "@orpc/client";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RunInGameOperationStatus } from "@/features/runInGame/status";
import "./_setup";

vi.mock("@/lib/orpc", () => ({
  orpcClient: {
    runInGame: { start: vi.fn(), diagnostics: vi.fn() },
    studio: { operations: { current: vi.fn() } },
  },
}));

import { type UseRunInGameArgs, useRunInGame } from "@/app/hooks/useRunInGame";
import { type RunLaunchArgs, useRunInGameLaunch } from "@/app/hooks/useRunInGameLaunch";
import { useRunInGameTerminalToast } from "@/app/hooks/useRunInGameTerminalToast";
import { getRecipeDefaultCanonicalConfig } from "@/features/configAuthoring/canonicalConfig";
import { buildLiveRuntimeSuggestionRecords } from "@/features/liveRuntime/model";
import { snapshotRunInGameInputs } from "@/features/runInGame/clientState";
import { orpcClient } from "@/lib/orpc";
import { useRunStore } from "@/stores/runStore";
import { DEFAULT_WORLD_SETTINGS } from "@/ui/constants/defaults";
import { uncertainRun } from "../runInGame/fixtures";

const canonicalConfig = getRecipeDefaultCanonicalConfig("standard");
const requestId = "12345678-1234-4567-89ab-123456789abc";
const runRpc = vi.mocked(orpcClient.runInGame.start);
const setupConfig = {
  gameOptions: {},
  mapOptions: {},
  playerOptions: [{ playerId: 0, options: {} }],
};

function runningStatus(requestId = "run-request"): RunInGameOperationStatus {
  return {
    requestId,
    diagnosticsId: "details-" + requestId,
    phase: "deploying",
    status: "running",
    recoveryActions: [],
  };
}

type FixtureArgs = UseRunInGameArgs & RunLaunchArgs;

function makeArgs(over: Partial<FixtureArgs> = {}): FixtureArgs {
  return {
    origin: { serverInstanceId: "first", serverStartedAt: "now" },
    seed: "123",
    gameSeed: "456",
    worldSettings: { ...DEFAULT_WORLD_SETTINGS },
    canonicalConfig,
    authoringRevision: 3,
    setupConfig,
    setSeed: vi.fn(),
    setGameSeed: vi.fn(),
    setSetupConfig: vi.fn(),
    liveRuntime: { status: "idle" },
    liveRuntimeSuggestions: [],
    runInGameOperation: null,
    setRunInGameOperation: vi.fn(),
    runInGameRunning: false,
    saveDeployRunning: false,
    browserRunning: false,
    runInGameSnapshot: null,
    setRunInGameSnapshot: vi.fn(),
    lastRunInGameToastRef: { current: null },
    setLocalError: vi.fn(),
    toast: vi.fn(),
    ...over,
  };
}

function setup(over: Partial<FixtureArgs> = {}) {
  vi.spyOn(crypto, "randomUUID").mockReturnValue(requestId);
  const setRunInGameSnapshot = vi.fn<FixtureArgs["setRunInGameSnapshot"]>();
  const props = makeArgs({ ...over, setRunInGameSnapshot });
  const view = renderHook(
    (current: FixtureArgs) => ({ ...useRunInGame(current), ...useRunInGameLaunch(current) }),
    {
      initialProps: props,
    }
  );
  return { ...view, props, setRunInGameSnapshot };
}

afterEach(() => {
  sessionStorage.clear();
  useRunStore.getState().setRunInGameSnapshot(null);
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("useRunInGame config handoff", () => {
  it("sends the complete config and retains an immutable submitted snapshot", async () => {
    const read = vi.spyOn(Storage.prototype, "getItem");
    const write = vi.spyOn(Storage.prototype, "setItem");
    runRpc.mockImplementation(async (attempt) => {
      expect(write.mock.contexts).toEqual([sessionStorage]);
      expect(read.mock.contexts.every((store) => store === sessionStorage)).toBe(true);
      expect(JSON.parse(sessionStorage.getItem("mapgen-studio.run-in-game.v1") ?? "null")).toEqual(
        attempt
      );
      return runningStatus(attempt.requestId);
    });
    const { result, setRunInGameSnapshot } = setup();

    await act(async () => result.current.handleRunInGame());

    expect(runRpc).toHaveBeenCalledWith(
      expect.objectContaining({
        canonicalConfig,
        seed: 123,
        gameSeed: 456,
      })
    );
    expect(runRpc.mock.calls[0]?.[0].canonicalConfig).not.toBe(canonicalConfig);
    const snapshotUpdate = setRunInGameSnapshot.mock.calls[0]?.[0];
    if (typeof snapshotUpdate === "function") {
      throw new Error("Run in Game launch must store an exact submitted snapshot");
    }
    const snapshot = snapshotUpdate;
    expect(snapshot).toMatchObject({
      requestId,
      authoringRevision: 3,
      launchEnvelope: { seed: 123, gameSeed: 456, canonicalConfig },
    });
    expect(snapshot?.launchEnvelope.canonicalConfig).not.toBe(canonicalConfig);
    expect(Object.isFrozen(snapshot?.launchEnvelope.canonicalConfig)).toBe(true);
    if (!snapshot) throw new Error("Missing submitted snapshot");
    useRunStore.getState().setRunInGameSnapshot(snapshot);
    expect(useRunStore.getState().runInGameSnapshot).toBe(snapshot);
    expect(write).toHaveBeenCalledOnce();
  });

  it("keeps the submitted settings when editing continues before acknowledgement", async () => {
    const response = deferred<RunInGameOperationStatus>();
    runRpc.mockReturnValue(response.promise);
    const draft = { ...setupConfig, gameOptions: { Victories: ["VICTORY_SCIENCE"] } };
    const world = { ...DEFAULT_WORLD_SETTINGS, playerCount: 6 };
    const { result, setRunInGameSnapshot } = setup({ setupConfig: draft, worldSettings: world });

    await act(async () => {
      const launch = result.current.handleRunInGame();
      expect(runRpc).toHaveBeenCalledOnce();
      expect(setRunInGameSnapshot).not.toHaveBeenCalled();
      draft.gameOptions.Victories.length = 0;
      world.playerCount = 8;
      response.resolve(runningStatus(requestId));
      await launch;
    });

    const sent = runRpc.mock.calls[0]?.[0];
    expect(sent?.setupConfig.gameOptions.Victories).toEqual(["VICTORY_SCIENCE"]);
    expect(sent?.worldSettings.playerCount).toBe(6);
    expect(setRunInGameSnapshot).toHaveBeenCalledWith({
      authoringRevision: 3,
      requestId,
      launchEnvelope: {
        seed: 123,
        gameSeed: 456,
        canonicalConfig,
        setupConfig: sent?.setupConfig,
        worldSettings: sent?.worldSettings,
      },
    });
  });

  it("rejects invalid configs before invoking Run in Game RPC", async () => {
    const { result, props } = setup({
      canonicalConfig: { ...canonicalConfig, config: {} },
    });

    await act(async () => result.current.handleRunInGame());

    expect(runRpc).not.toHaveBeenCalled();
    expect(props.setLocalError).toHaveBeenCalledWith(
      "Run in Game failed: config is invalid for this recipe."
    );
  });

  it("rejects an invalid game seed before invoking Run in Game RPC", async () => {
    const { result, props } = setup({ gameSeed: "2147483648" });

    await act(async () => result.current.handleRunInGame());

    expect(runRpc).not.toHaveBeenCalled();
    expect(props.setLocalError).toHaveBeenCalledWith(
      expect.stringContaining("Game seed must be between -2147483648 and 2147483647")
    );
  });

  it("submits distinct negative signed map and game seeds", async () => {
    runRpc.mockResolvedValue(runningStatus(requestId));
    const { result } = setup({ seed: "-123", gameSeed: "-456" });

    await act(async () => result.current.handleRunInGame());

    expect(runRpc).toHaveBeenCalledWith(expect.objectContaining({ seed: -123, gameSeed: -456 }));
  });

  it("keeps a matching draft receipt without offering Apply for a turn-only observation", () => {
    const props = makeArgs();
    const requestId = "old-run";
    const { result } = renderHook(() =>
      useRunInGame({
        ...props,
        runInGameOperation: uncertainRun(requestId),
        runInGameSnapshot: {
          ...snapshotRunInGameInputs({ ...props, seed: 123, gameSeed: 456 }),
          requestId,
        },
        liveRuntime: {
          status: "ok",
          turn: 41,
          snapshotStatus: "idle",
          bindingStatus: "unbound-runtime",
        },
        liveRuntimeSuggestions: buildLiveRuntimeSuggestionRecords({
          sourceSnapshotId: "A",
          seed: 123,
        }),
      })
    );

    expect(result.current.runInGameCurrentRelation).toBe("current");
    expect(result.current.syncStudioFromLiveGame).toBeUndefined();
  });

  it("rejects a late Apply after a same-seed snapshot change and accepts the new suggestion without Run history", () => {
    const props = makeArgs({
      liveRuntime: { status: "ok", seed: 123, snapshotId: "A" },
      liveRuntimeSuggestions: buildLiveRuntimeSuggestionRecords({
        sourceSnapshotId: "A",
        gameSeed: 111,
      }),
    });
    const { result, rerender } = renderHook(useRunInGame, { initialProps: props });
    const applyA = result.current.syncStudioFromLiveGame;
    expect(applyA).toBeDefined();

    const liveRuntime = { status: "ok" as const, seed: 123, snapshotId: "B" };
    rerender({ ...props, liveRuntime });
    expect(result.current.syncStudioFromLiveGame).toBeUndefined();
    const next = {
      ...props,
      liveRuntime,
      liveRuntimeSuggestions: buildLiveRuntimeSuggestionRecords({
        sourceSnapshotId: "B",
        gameSeed: 222,
      }),
    };
    rerender(next);
    act(() => applyA?.());
    expect(props.setGameSeed).not.toHaveBeenCalled();
    const applyB = result.current.syncStudioFromLiveGame;
    rerender({ ...next, browserRunning: true });
    act(() => applyB?.());
    expect(props.setGameSeed).not.toHaveBeenCalled();
    rerender(next);
    act(() => result.current.syncStudioFromLiveGame?.());
    expect(props.setGameSeed).toHaveBeenCalledExactlyOnceWith("222");
  });

  it("syncs independently observed map and game seeds before the next launch", () => {
    const setSeed = vi.fn();
    const setGameSeed = vi.fn();
    const nextSetup = {
      gameOptions: { Difficulty: "DIFFICULTY_CUSTOM" },
      mapOptions: {},
      playerOptions: [{ playerId: 0, options: {} }],
    } as const;
    const sourceSnapshotId = "live-setup-1";
    const { result } = setup({
      setSeed,
      setGameSeed,
      liveRuntime: { status: "ok", snapshotId: sourceSnapshotId },
      liveRuntimeSuggestions: buildLiveRuntimeSuggestionRecords({
        sourceSnapshotId,
        seed: 111,
        gameSeed: -222,
        setupConfig: nextSetup,
      }),
    });

    act(() => result.current.syncStudioFromLiveGame?.());

    expect(setSeed).toHaveBeenCalledWith("111");
    expect(setGameSeed).toHaveBeenCalledWith("-222");
  });

  it("does not replace the game seed when live evidence has no admitted game-seed suggestion", () => {
    const setSeed = vi.fn();
    const setGameSeed = vi.fn();
    const sourceSnapshotId = "live-setup-2";
    const { result } = setup({
      setSeed,
      setGameSeed,
      liveRuntime: { status: "ok", snapshotId: sourceSnapshotId },
      liveRuntimeSuggestions: buildLiveRuntimeSuggestionRecords({
        sourceSnapshotId,
        seed: 333,
      }),
    });

    act(() => result.current.syncStudioFromLiveGame?.());

    expect(setSeed).toHaveBeenCalledWith("333");
    expect(setGameSeed).not.toHaveBeenCalled();
  });

  it.each([
    [new Error("private connection detail"), "status unknown"],
    [
      createORPCErrorFromJson({
        code: "INTERNAL_SERVER_ERROR",
        defined: true,
        message: "private cause",
        data: undefined,
      }),
      "status unknown",
    ],
    [
      createORPCErrorFromJson({
        code: "CONFLICT",
        defined: false,
        message: "private transport error",
        data: { beforeWrite: true, requestId },
      }),
      "status unknown",
    ],
    [
      createORPCErrorFromJson({
        code: "CONFLICT",
        defined: true,
        message: "private owner",
        data: { beforeWrite: true, requestId },
      }),
      "Another operation",
    ],
    [
      createORPCErrorFromJson({
        code: "BAD_REQUEST",
        defined: true,
        message: "private input",
        data: { beforeWrite: true, requestId, safeFailureCategory: "request-validation" },
      }),
      "Check the map",
    ],
    [
      createORPCErrorFromJson({
        code: "SERVICE_UNAVAILABLE",
        defined: true,
        message: "private resource",
        data: { beforeWrite: true, requestId },
      }),
      "unavailable",
    ],
  ] as const)("handles %s without retrying or inventing an operation", async (error, copy) => {
    runRpc.mockRejectedValueOnce(error);
    const { result, props } = setup();

    await act(async () => result.current.handleRunInGame());

    expect(runRpc).toHaveBeenCalledTimes(1);
    expect(props.setRunInGameOperation).not.toHaveBeenCalled();
    expect(props.setRunInGameSnapshot).not.toHaveBeenCalled();
    expect(props.toast).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(copy), {
      variant: "error",
    });
    expect(props.setLocalError).toHaveBeenLastCalledWith(expect.stringContaining(copy));
    expect(
      JSON.stringify([vi.mocked(props.toast).mock.calls, vi.mocked(props.setLocalError).mock.calls])
    ).not.toContain("private");
  });

  it("does not regress a terminal event when the accepted start response arrives later", async () => {
    const response = deferred<RunInGameOperationStatus>();
    const toastStamp = { current: null as string | null };
    let operation: RunInGameOperationStatus | null = null;
    const setRunInGameOperation: FixtureArgs["setRunInGameOperation"] = (update) => {
      operation = typeof update === "function" ? update(operation) : update;
    };
    runRpc.mockReturnValue(response.promise);
    const { result, props } = setup({ setRunInGameOperation, lastRunInGameToastRef: toastStamp });
    let launch: Promise<void> | undefined;

    await act(async () => {
      launch = result.current.handleRunInGame();
      await Promise.resolve();
    });
    operation = uncertainRun(requestId);
    toastStamp.current = requestId;
    await act(async () => result.current.handleRunInGame());
    expect(runRpc).toHaveBeenCalledTimes(1);
    expect(props.toast).toHaveBeenCalledWith(
      "Run in Game is still being admitted; wait for the request to settle.",
      { variant: "info" }
    );
    await act(async () => {
      response.resolve(runningStatus(requestId));
      await launch;
    });

    expect(operation).toEqual(uncertainRun(requestId));
    expect(toastStamp.current).toBe(requestId);
    expect(props.toast).not.toHaveBeenCalledWith(expect.stringContaining("started"), {
      variant: "info",
    });
  });

  it("reports cancellation and refused launch separately", () => {
    const toast = vi.fn();
    const toastStamp = { current: null as string | null };
    const { rerender } = renderHook(
      (operation: RunInGameOperationStatus) =>
        useRunInGameTerminalToast({
          runInGameOperation: operation,
          lastRunInGameToastRef: toastStamp,
          toast,
        }),
      { initialProps: runningStatus("cancelled-run") }
    );

    rerender({
      requestId: "cancelled-run",
      diagnosticsId: "details-cancelled-run",
      status: "cancelled",
      phase: "cancelled",
      safeFailureCategory: "operation-cancelled",
      recoveryActions: [],
    });
    rerender({
      requestId: "refused-run",
      diagnosticsId: "details-refused-run",
      status: "failed",
      phase: "failed",
      safeFailureCategory: "runtime-control",
      recoveryActions: ["copy-diagnostics"],
    });
    expect(toast.mock.calls).toEqual([
      ["Run in Game cancelled: operation-cancelled", { variant: "error" }],
      ["Run in Game failed: runtime-control", { variant: "error" }],
    ]);
  });

  it("announces uncertainty once and suppresses retained historical terminals", () => {
    const requestId = "run-terminal-toast";
    const toast = vi.fn();
    const toastStamp = { current: null as string | null };
    const view = renderHook(
      ({ operation }: { operation: RunInGameOperationStatus }) =>
        useRunInGameTerminalToast({
          runInGameOperation: operation,
          lastRunInGameToastRef: toastStamp,
          toast,
        }),
      { initialProps: { operation: runningStatus(requestId) } }
    );

    expect(toast).not.toHaveBeenCalled();
    view.rerender({ operation: uncertainRun(requestId) });
    expect(toast).toHaveBeenCalledExactlyOnceWith(
      "Run in Game status unknown. Check the Game bar for diagnostics.",
      { variant: "error" }
    );
    view.rerender({ operation: uncertainRun(requestId) });
    expect(toast).toHaveBeenCalledTimes(1);
    view.unmount();

    const historicalToast = vi.fn();
    renderHook(() =>
      useRunInGameTerminalToast({
        runInGameOperation: uncertainRun(requestId),
        lastRunInGameToastRef: { current: requestId },
        toast: historicalToast,
      })
    );
    expect(historicalToast).not.toHaveBeenCalled();
  });
});

describe("copying Run in Game diagnostics", () => {
  const operation = uncertainRun("run-1");
  const lookup = vi.mocked(orpcClient.runInGame.diagnostics);
  const diagnostics = {
    diagnosticsId: operation.diagnosticsId,
    requestId: operation.requestId,
    createdAt: "2026-06-10T00:00:00.000Z",
    updatedAt: "2026-06-10T00:00:01.000Z",
    sections: { operation: { ...operation, internal: "details" }, dispatch: "sent" as const },
  };

  function prepareCopy() {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const { result, props } = setup({
      runInGameOperation: operation,
      lastRunInGameToastRef: { current: operation.requestId },
    });
    return { copy: result.current.copyRunInGameDiagnostics, writeText, toast: props.toast };
  }

  afterEach(() => vi.unstubAllGlobals());

  it.each(["not-found", "unavailable"] as const)(
    "leaves the clipboard intact on %s",
    async (reason) => {
      const { copy, writeText, toast } = prepareCopy();
      lookup.mockResolvedValueOnce({ ok: false, diagnosticsId: operation.diagnosticsId, reason });
      await copy();
      expect(lookup).toHaveBeenCalledExactlyOnceWith({ diagnosticsId: operation.diagnosticsId });
      expect(writeText).not.toHaveBeenCalled();
      expect(toast).toHaveBeenCalledExactlyOnceWith(
        reason === "not-found"
          ? "Run in Game diagnostics were not found."
          : "Run in Game diagnostics are unavailable.",
        { variant: "error" }
      );
    }
  );

  it("does not disclose a failed lookup or overwrite the clipboard", async () => {
    const { copy, writeText, toast } = prepareCopy();
    lookup.mockRejectedValueOnce(new Error("private transport details"));
    await copy();
    expect(writeText).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledExactlyOnceWith("Run in Game diagnostics are unavailable.", {
      variant: "error",
    });
  });

  it("does not report success when the browser denies clipboard access", async () => {
    const { copy, writeText, toast } = prepareCopy();
    lookup.mockResolvedValueOnce({ ok: true, diagnostics });
    writeText.mockRejectedValueOnce(new Error("private browser details"));
    await copy();
    expect(writeText).toHaveBeenCalledOnce();
    expect(toast).toHaveBeenCalledExactlyOnceWith("Could not copy Run in Game diagnostics.", {
      variant: "error",
    });
  });

  it("rejects a record for a different request", async () => {
    const { copy, writeText } = prepareCopy();
    lookup.mockResolvedValueOnce({ ok: true, diagnostics: { ...diagnostics, requestId: "other" } });
    await copy();
    expect(writeText).not.toHaveBeenCalled();
  });
  it("copies only public receipt fields after a matching lookup", async () => {
    const { copy, writeText, toast } = prepareCopy();
    lookup.mockResolvedValueOnce({ ok: true, diagnostics });
    await copy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      JSON.stringify(
        {
          requestId: operation.requestId,
          diagnosticsId: operation.diagnosticsId,
          phase: operation.phase,
          status: operation.status,
          dispatch: "sent",
          safeFailureCategory: "attribution",
        },
        null,
        2
      )
    );
    expect(toast).toHaveBeenCalledExactlyOnceWith("Run in Game diagnostics copied", {
      variant: "info",
    });
  });
});

function deferred<T>() {
  let resolvePromise = (_value: T): void => {
    throw new Error("Deferred promise resolver was not initialized");
  };
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve;
  });
  return { promise, resolve: resolvePromise };
}
