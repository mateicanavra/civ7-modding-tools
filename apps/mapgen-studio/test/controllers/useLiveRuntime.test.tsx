// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudioOperationsCurrent } from "@/lib/orpc";
import "./_setup";

const studioClientMocks = vi.hoisted(() => ({
  watch: vi.fn(),
  liveWatch: vi.fn(),
  current: vi.fn(),
  snapshot: vi.fn(),
  status: vi.fn(),
}));

vi.mock("@/lib/orpc", () => ({
  orpcClient: {
    studio: {
      serverInfo: studioClientMocks.status,
      eventsWatch: studioClientMocks.watch,
      liveWatch: studioClientMocks.liveWatch,
    },
    operations: { current: studioClientMocks.current },
    control: { live: { snapshot: studioClientMocks.snapshot, status: studioClientMocks.status } },
    mapConfigs: { status: studioClientMocks.status },
    runInGame: { status: studioClientMocks.status },
  },
}));

vi.mock("@/features/civ7Setup/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/civ7Setup/api")>();
  return {
    ...actual,
    fetchCiv7SetupConfig: vi.fn(async () => ({
      ok: false as const,
      error: "setup unavailable (test stub)",
      observedAt: "2026-06-29T00:00:00.000Z",
    })),
  };
});

import { useLiveRuntime } from "@/app/hooks/useLiveRuntime";
import { useStudioEvents } from "@/app/hooks/useStudioEvents";
import { fetchCiv7SetupConfig } from "@/features/civ7Setup/api";
import type { LiveRuntimeStatusState } from "@/features/liveRuntime/model";

const setupFetch = vi.mocked(fetchCiv7SetupConfig);

const okStatus = (over: Partial<LiveRuntimeStatusState> = {}): LiveRuntimeStatusState => ({
  status: "ok",
  snapshotId: "snap-1",
  ...over,
});

beforeEach(() => {
  setupFetch.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("Studio event-driven live-runtime composition", () => {
  it("announces a same-turn replacement without inferring a change from a missing observation", () => {
    const { result } = renderHook(() => useLiveRuntime());
    const observe = (boot: string, turn = 41, epoch = 1) =>
      act(() =>
        result.current.applyLiveGameState({
          status: "ok",
          turn,
          bindingStatus: "unbound-runtime",
          observedTarget: { serverInstanceId: "daemon", target: { realm: "game", boot, epoch } },
        })
      );
    observe("A");
    observe("A");
    expect(result.current.liveRuntime.changeNotice).toBeUndefined();
    observe("B");
    expect(result.current.liveRuntime.changeNotice).toBe("Game view changed");
    observe("B");
    expect(result.current.liveRuntime.changeNotice).toBe("Game view changed");
    observe("B", 42);
    expect(result.current.liveRuntime.changeNotice).toBeUndefined();
    observe("B", 42, 2);
    expect(result.current.liveRuntime.changeNotice).toBe("Connection changed");
    act(() => result.current.applyLiveGameState({ status: "error" }));
    expect(result.current.liveRuntime.changeNotice).toBeUndefined();
    observe("B", 42, 2);
    expect(result.current.liveRuntime.changeNotice).toBeUndefined();
    act(() => result.current.applyLiveGameState({ status: "idle" }));
    observe("C", 42);
    expect(result.current.liveRuntime.changeNotice).toBeUndefined();
    expect(setupFetch).not.toHaveBeenCalled();
  });

  it("recovers operations on a proxy host and reads live setup only on explicit demand", async () => {
    const current: StudioOperationsCurrent = {
      ok: true,
      serverInstanceId: "instance",
      serverStartedAt: "start",
      observedAt: "now",
      runInGame: { active: null, recent: [] },
      saveDeploy: { active: null, recent: [] },
    };
    studioClientMocks.current.mockResolvedValue(current);
    studioClientMocks.watch.mockImplementation(async function* () {
      yield { type: "hello", ...current };
      yield { type: "operation", observedAt: "then" };
      await new Promise(() => {});
    });
    const closed = vi.fn();
    studioClientMocks.liveWatch.mockImplementation(async (_input, { signal }) => {
      signal.addEventListener("abort", closed);
      return (async function* () {
        yield { type: "live-game", observedAt: "now", state: okStatus({ snapshotHash: "fresh" }) };
        await new Promise((resolve) => signal.addEventListener("abort", resolve));
      })();
    });
    const targets = {
      onDaemonReady: vi.fn(),
      setRunInGameOperation: vi.fn(),
      setSaveDeployOperation: vi.fn(),
      markRunInGameToastHandled: vi.fn(),
      clearLocalError: vi.fn(),
      setLocalError: vi.fn(),
    };
    const { result, rerender, unmount } = renderHook(
      ({ enabled, watching }) => {
        useStudioEvents({ ...targets, enabled });
        return useLiveRuntime(watching);
      },
      { initialProps: { enabled: false, watching: false } }
    );
    expect(studioClientMocks.watch).not.toHaveBeenCalled();
    expect(studioClientMocks.current).not.toHaveBeenCalled();
    expect(targets.onDaemonReady).not.toHaveBeenCalled();
    rerender({ enabled: true, watching: false });
    await waitFor(() => expect(studioClientMocks.current).toHaveBeenCalledTimes(2));
    expect(targets.onDaemonReady).toHaveBeenCalledExactlyOnceWith({
      serverInstanceId: "instance",
      serverStartedAt: "start",
    });
    expect(studioClientMocks.liveWatch).not.toHaveBeenCalled();
    expect(setupFetch).not.toHaveBeenCalled();
    rerender({ enabled: true, watching: true });
    await waitFor(() => expect(setupFetch).toHaveBeenCalledOnce());
    expect(result.current.liveRuntime.snapshotHash).toBe("fresh");
    expect(studioClientMocks.snapshot).not.toHaveBeenCalled();
    rerender({ enabled: true, watching: false });
    expect(closed).toHaveBeenCalledOnce();
    expect(result.current.liveRuntime.status).toBe("idle");
    expect(studioClientMocks.watch).toHaveBeenCalledOnce();
    expect(targets.onDaemonReady).toHaveBeenCalledOnce();
    unmount();
  });
});

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

type SetupResult = Awaited<ReturnType<typeof fetchCiv7SetupConfig>>;
const observation = (seed: number): SetupResult => ({
  ok: true,
  observedAt: "2026-06-29T00:00:00.000Z",
  setup: {
    parameters: [{ id: "GameRandomSeed", exists: true, value: seed }],
    players: [{ playerId: 0, parameters: [] }],
  },
});

describe("Live setup follows pushed evidence", () => {
  it.each(["next", "snap-1"])(
    "drops a slow setup result after snapshot %s, even for a replay",
    async (snapshotId) => {
      const first = deferred<SetupResult>();
      const second = deferred<SetupResult>();
      setupFetch.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
      const { result } = renderHook(() => useLiveRuntime());
      act(() => result.current.applyLiveGameState(okStatus()));
      const oldSignal = setupFetch.mock.calls[0]?.[0]?.signal;
      expect(oldSignal?.aborted).toBe(false);
      act(() => result.current.applyLiveGameState(okStatus({ snapshotId })));
      expect(oldSignal?.aborted).toBe(true);
      await act(async () => second.resolve(observation(99)));
      const current = result.current.liveSetup;
      expect(current.status).toBe("ok");
      await act(async () => first.resolve(observation(1)));
      expect(result.current.liveSetup).toBe(current);
      expect(result.current.liveRuntimeSuggestions).toContainEqual(
        expect.objectContaining({
          sourceSnapshotId: snapshotId,
          affectedConfigPath: "gameSeed",
          value: "99",
        })
      );
      expect(studioClientMocks.snapshot).not.toHaveBeenCalled();
    }
  );

  it("keeps an unexpected local failure out of setup feedback", async () => {
    setupFetch.mockRejectedValueOnce(new Error("private"));
    const { result } = renderHook(() => useLiveRuntime());
    act(() => result.current.applyLiveGameState(okStatus()));
    await waitFor(() =>
      expect(result.current.liveSetup).toMatchObject({
        status: "error",
        error: "Live setup unavailable",
      })
    );
  });

  it("aborts on unmount without consuming a late response", async () => {
    const reply = deferred<SetupResult>();
    setupFetch.mockReturnValueOnce(reply.promise);
    const { result, unmount } = renderHook(() => useLiveRuntime());
    act(() => result.current.applyLiveGameState(okStatus()));
    unmount();
    expect(setupFetch.mock.calls[0]?.[0]?.signal?.aborted).toBe(true);
    const consumed = vi.fn();
    await act(async () =>
      reply.resolve(
        new Proxy(observation(1), {
          get(target, key) {
            if (key === "ok") consumed();
            return Reflect.get(target, key);
          },
        })
      )
    );
    expect(consumed).not.toHaveBeenCalled();
  });

  it.each([
    okStatus({ status: "error" }),
    okStatus({ snapshotId: undefined }),
    {
      status: "ok",
      turn: 41,
      autoplayActive: false,
      observedTarget: {
        serverInstanceId: "daemon",
        target: { realm: "game", boot: "B", epoch: 1 },
      },
      snapshotStatus: "idle",
      bindingStatus: "unbound-runtime",
    },
  ] as const)(
    "clears stale suggestions and skips reads without usable evidence: %o",
    async (state) => {
      const reply = deferred<SetupResult>();
      setupFetch.mockResolvedValueOnce(observation(2)).mockReturnValueOnce(reply.promise);
      const { result } = renderHook(() => useLiveRuntime());
      await act(async () => result.current.applyLiveGameState(okStatus()));
      expect(result.current.liveRuntimeSuggestions.length).toBeGreaterThan(0);
      act(() => result.current.applyLiveGameState(okStatus()));
      act(() => result.current.applyLiveGameState(state));
      expect(setupFetch.mock.calls[1]?.[0]?.signal?.aborted).toBe(true);
      expect(setupFetch).toHaveBeenCalledTimes(2);
      await act(async () => reply.resolve(observation(1)));
      expect(result.current.liveRuntime).toEqual(state);
      expect(result.current.liveSetup.status).toBe("idle");
      expect(result.current.liveRuntimeSuggestions).toEqual([]);
      expect(studioClientMocks.snapshot).not.toHaveBeenCalled();
    }
  );
});

describe("useLiveRuntime — exact live setup suggestions", () => {
  it("projects GameRandomSeed as a distinct game-seed suggestion", async () => {
    setupFetch.mockResolvedValueOnce({
      ok: true,
      observedAt: "2026-06-29T00:00:00.000Z",
      setup: {
        parameters: [{ id: "GameRandomSeed", exists: true, value: -456 }],
        players: [{ playerId: 0, parameters: [] }],
      },
    });
    const { result } = renderHook(() => useLiveRuntime());

    act(() => result.current.applyLiveGameState(okStatus({ seed: 123 })));

    await waitFor(() =>
      expect(result.current.liveRuntimeSuggestions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ affectedConfigPath: "seed", value: "123" }),
          expect.objectContaining({ affectedConfigPath: "gameSeed", value: "-456" }),
        ])
      )
    );
  });

  it("does not fabricate a game-seed suggestion from malformed live evidence", async () => {
    setupFetch.mockResolvedValueOnce({
      ok: true,
      observedAt: "2026-06-29T00:00:00.000Z",
      setup: {
        parameters: [{ id: "GameRandomSeed", exists: true, value: "not-a-seed" }],
        players: [{ playerId: 0, parameters: [] }],
      },
    });
    const { result } = renderHook(() => useLiveRuntime());

    act(() => result.current.applyLiveGameState(okStatus({ seed: 123 })));

    await waitFor(() => expect(result.current.liveSetup.status).toBe("ok"));
    expect(
      result.current.liveRuntimeSuggestions.some(
        ({ affectedConfigPath }) => affectedConfigPath === "gameSeed"
      )
    ).toBe(false);
  });
});
