// @vitest-environment jsdom

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StudioOperationsCurrent } from "@/lib/orpc";
import "./_setup";

const studioClientMocks = vi.hoisted(() => ({
  watch: vi.fn(),
  liveWatch: vi.fn(),
  current: vi.fn(),
  seeds: vi.fn(),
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
    control: {
      reportedSeeds: studioClientMocks.seeds,
    },
    mapConfigs: { status: studioClientMocks.status },
    runInGame: { status: studioClientMocks.status },
  },
}));

import { useLiveRuntime } from "@/app/hooks/useLiveRuntime";
import { useStudioEvents } from "@/app/hooks/useStudioEvents";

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
    expect(studioClientMocks.seeds).not.toHaveBeenCalled();
  });

  it("recovers operations on a proxy host without reading seeds from watch events", async () => {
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
        yield { type: "live-game", observedAt: "now", state: { status: "ok", turn: 41 } };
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
    expect(studioClientMocks.seeds).not.toHaveBeenCalled();
    rerender({ enabled: true, watching: true });
    await waitFor(() => expect(result.current.liveRuntime.turn).toBe(41));
    expect(studioClientMocks.seeds).not.toHaveBeenCalled();
    rerender({ enabled: true, watching: false });
    expect(closed).toHaveBeenCalledOnce();
    expect(result.current.liveRuntime.status).toBe("idle");
    expect(studioClientMocks.watch).toHaveBeenCalledOnce();
    expect(targets.onDaemonReady).toHaveBeenCalledOnce();
    unmount();
  });
});
