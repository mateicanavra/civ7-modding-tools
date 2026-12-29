import { useCallback, useEffect, useRef, useState } from "react";
import type { Civ7SetupSnapshot } from "../../features/civ7Setup/api";

import { fetchCiv7SetupConfig } from "../../features/civ7Setup/api";
import {
  normalizeStudioSetupConfig,
  studioSetupConfigFromLiveSnapshot,
} from "../../features/civ7Setup/setupConfig";
import {
  buildLiveRuntimeSetupRequestKey,
  buildLiveRuntimeSuggestionRecords,
  type LiveRuntimeStatusState,
  type LiveRuntimeSuggestionRecord,
  observeLiveGame,
  selectLiveRuntimeGameSeed,
  shouldCommitLiveRuntimeSetup,
} from "../../features/liveRuntime/model";
import { orpcClient, type StudioLiveGameEvent } from "../../lib/orpc";
import { isAbortLikeError } from "../../shared/async";
import { consumeStudioEventStream } from "./useStudioEvents";

export type UseLiveRuntimeResult = {
  /** Live runtime status state (snapshot/binding/failure machine). */
  liveRuntime: LiveRuntimeStatusState;
  /** Setter for `liveRuntime` — used by autoplay toggle (slice 2.12) + run-in-game (2.11). */
  setLiveRuntime: React.Dispatch<React.SetStateAction<LiveRuntimeStatusState>>;
  /** Live runtime sync-back suggestion records (visible-studio-control only). */
  liveRuntimeSuggestions: ReadonlyArray<LiveRuntimeSuggestionRecord>;
  /** Live setup snapshot (idle/ok/error) consumed by the host setup-options derivation. */
  liveSetup: {
    status: "idle" | "ok" | "error";
    setup?: Civ7SetupSnapshot;
    updatedAt?: string;
    error?: string;
  };
  /** Apply the daemon's observation without replacing its identity with a tile hash. */
  applyLiveGameState: (statusState: LiveRuntimeStatusState) => void;
};

/** Keeps setup suggestions tied to the latest accepted game snapshot. */
export function useLiveRuntime(watching = false): UseLiveRuntimeResult {
  const activeLiveSetupRequestKeyRef = useRef<string | null>(null);
  const liveSetupAbortRef = useRef<AbortController | null>(null);
  const liveRuntimeMountedRef = useRef(true);
  const [liveRuntime, setLiveRuntime] = useState<LiveRuntimeStatusState>({
    status: "idle",
    snapshotStatus: "idle",
    bindingStatus: "unbound-runtime",
    failureCount: 0,
  });
  const [liveRuntimeSuggestions, setLiveRuntimeSuggestions] = useState<
    ReadonlyArray<LiveRuntimeSuggestionRecord>
  >([]);
  const [liveSetup, setLiveSetup] = useState<{
    status: "idle" | "ok" | "error";
    setup?: Civ7SetupSnapshot;
    updatedAt?: string;
    error?: string;
  }>({ status: "idle" });

  useEffect(() => {
    liveRuntimeMountedRef.current = true;
    return () => {
      liveRuntimeMountedRef.current = false;
      liveSetupAbortRef.current?.abort();
    };
  }, []);

  const refreshLiveSetupFromEvent = useCallback(async (statusState: LiveRuntimeStatusState) => {
    liveSetupAbortRef.current?.abort();
    const sourceSnapshotId = statusState.snapshotId;
    if (statusState.status !== "ok" || !sourceSnapshotId) {
      activeLiveSetupRequestKeyRef.current = null;
      setLiveSetup({ status: "idle" });
      setLiveRuntimeSuggestions([]);
      return;
    }
    const setupAbortController = new AbortController();
    liveSetupAbortRef.current = setupAbortController;
    const setupRequestKey = buildLiveRuntimeSetupRequestKey(statusState);
    if (activeLiveSetupRequestKeyRef.current !== setupRequestKey) {
      setLiveSetup({ status: "idle" });
      setLiveRuntimeSuggestions([]);
    }
    activeLiveSetupRequestKeyRef.current = setupRequestKey;
    const shouldCommitSetup = () =>
      liveRuntimeMountedRef.current &&
      shouldCommitLiveRuntimeSetup({
        activeRequestKey: activeLiveSetupRequestKeyRef.current,
        resultRequestKey: setupRequestKey,
        aborted: setupAbortController.signal.aborted,
      });

    try {
      const setup = await fetchCiv7SetupConfig({ signal: setupAbortController.signal });
      if (!shouldCommitSetup()) return;
      const suggestedSetupConfig = setup.ok
        ? normalizeStudioSetupConfig(studioSetupConfigFromLiveSnapshot(setup.setup))
        : undefined;
      const suggestedGameSeed = setup.ok ? selectLiveRuntimeGameSeed(setup.setup) : undefined;
      if (setup.ok) {
        setLiveSetup({ status: "ok", setup: setup.setup, updatedAt: setup.observedAt });
      } else {
        setLiveSetup({
          status: "error",
          error: setup.error,
          updatedAt: setup.observedAt ?? new Date().toISOString(),
        });
      }
      setLiveRuntimeSuggestions(
        buildLiveRuntimeSuggestionRecords({
          sourceSnapshotId,
          seed: statusState.seed,
          gameSeed: suggestedGameSeed,
          setupConfig: suggestedSetupConfig,
          provedStudioRun: false,
        })
      );
    } catch (err) {
      if (!liveRuntimeMountedRef.current || isAbortLikeError(err)) return;
      if (!shouldCommitSetup()) return;
      const observedAt = new Date().toISOString();
      setLiveSetup({
        status: "error",
        error: "Live setup unavailable",
        updatedAt: observedAt,
      });
      setLiveRuntimeSuggestions(
        buildLiveRuntimeSuggestionRecords({
          sourceSnapshotId,
          seed: statusState.seed,
          provedStudioRun: false,
          now: () => new Date(observedAt),
        })
      );
    }
  }, []);

  const applyLiveGameState = useCallback(
    (statusState: LiveRuntimeStatusState) => {
      setLiveRuntime((previous) => observeLiveGame(previous, statusState));
      void refreshLiveSetupFromEvent(statusState);
    },
    [refreshLiveSetupFromEvent]
  );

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
          snapshotStatus: "idle",
          bindingStatus: "unbound-runtime",
          failureCount: 1,
          error: "Live unavailable",
        }),
    });
    return () => {
      controller.abort();
      liveSetupAbortRef.current?.abort();
      if (liveRuntimeMountedRef.current) {
        applyLiveGameState({
          status: "idle",
          snapshotStatus: "idle",
          bindingStatus: "unbound-runtime",
          failureCount: 0,
        });
      }
    };
  }, [watching, applyLiveGameState]);

  return {
    liveRuntime,
    setLiveRuntime,
    liveRuntimeSuggestions,
    liveSetup,
    applyLiveGameState,
  };
}
