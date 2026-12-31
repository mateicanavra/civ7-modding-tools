import { useCallback, useEffect, useState } from "react";
import { type LiveRuntimeStatusState, observeLiveGame } from "../../features/liveRuntime/model";
import { orpcClient, type StudioLiveGameEvent } from "../../lib/orpc";
import { consumeStudioEventStream } from "./useStudioEvents";

export type UseLiveRuntimeResult = {
  /** Latest turn, target and watch status. */
  liveRuntime: LiveRuntimeStatusState;
  setLiveRuntime: React.Dispatch<React.SetStateAction<LiveRuntimeStatusState>>;
  /** Accept a watch event and retain evidence of any interruption. */
  applyLiveGameState: (statusState: LiveRuntimeStatusState) => void;
};

/** Watch only while connected. Reading reported settings is a separate user action. */
export function useLiveRuntime(watching = false): UseLiveRuntimeResult {
  const [liveRuntime, setLiveRuntime] = useState<LiveRuntimeStatusState>({
    status: "idle",
    failureCount: 0,
  });
  const applyLiveGameState = useCallback((next: LiveRuntimeStatusState) => {
    setLiveRuntime((previous) => observeLiveGame(previous, next));
  }, []);

  useEffect(() => {
    if (!watching) return;
    const controller = new AbortController();
    void consumeStudioEventStream<StudioLiveGameEvent>({
      signal: controller.signal,
      open: (signal) => orpcClient.studio.liveWatch({}, { signal }),
      receive(event) {
        applyLiveGameState(event.state);
        return "continue";
      },
      onUnexpectedEnd: () =>
        applyLiveGameState({
          status: "error",
          failureCount: 1,
          error: "Live unavailable",
        }),
    });
    return () => {
      controller.abort();
      applyLiveGameState({
        status: "idle",
        failureCount: 0,
      });
    };
  }, [watching, applyLiveGameState]);

  return {
    liveRuntime,
    setLiveRuntime,
    applyLiveGameState,
  };
}
