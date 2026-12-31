import { useEffect, useState } from "react";
import type { RunInGameOperationStatus } from "../../features/runInGame/status";
import type { StudioEvent, StudioHelloEvent, StudioOperationsCurrent } from "../../lib/orpc";
import { orpcClient } from "../../lib/orpc";
import {
  readAndAdoptStudioOperationsCurrent,
  type StudioOperationAdoptionTargets,
} from "../operationAdoption";
import {
  formatStudioDaemonIdentityMismatch,
  identityFromStudioOperationsCurrent,
  STUDIO_EVENT_STREAM_ERROR,
  type StudioDaemonIdentity,
} from "../studioEventRecovery";
import { useLatestRef } from "./useLatestRef";

const STUDIO_EVENT_STREAM_REOPEN_DELAY_MS = 2_000;

type StudioEventRecoveryLane = "stream" | "current";
type StudioHelloDisposition = "continue" | "reopen";

/** Keeps independent recovery owners behind one prioritized, exact-clear banner. */
export function createStudioEventRecoveryErrors(args: {
  setLocalError(message: string): void;
  clearLocalError(message: string): void;
}) {
  const errors: Record<StudioEventRecoveryLane, string | null> = {
    stream: null,
    current: null,
  };
  let published: string | null = null;

  const publish = () => {
    const next = errors.current ?? errors.stream;
    if (next === published) return;
    const previous = published;
    published = next;
    if (next !== null) {
      args.setLocalError(next);
    } else if (previous !== null) {
      args.clearLocalError(previous);
    }
  };

  return {
    set(lane: StudioEventRecoveryLane, message: string) {
      errors[lane] = message;
      publish();
    },
    clear(lane: StudioEventRecoveryLane) {
      errors[lane] = null;
      publish();
    },
  };
}

function waitForStudioEventStreamReopen(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timeoutId);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timeoutId = setTimeout(finish, STUDIO_EVENT_STREAM_REOPEN_DELAY_MS);
    signal.addEventListener("abort", finish, { once: true });
  });
}

/** Reconciles current state only when it belongs to the subscribing daemon. */
export async function reconcileStudioOperationsCurrent(
  args: Readonly<{
    signal: AbortSignal;
    expectedIdentity: StudioDaemonIdentity;
    readCurrent(): Promise<StudioOperationsCurrent>;
    targets: StudioOperationAdoptionTargets;
    getCurrentRunInGameOperation(): RunInGameOperationStatus | null;
    onRecoveryError(message: string): void;
    onRecovered(current: StudioOperationsCurrent): void;
  }>
): Promise<boolean> {
  let adopted = false;
  await readAndAdoptStudioOperationsCurrent({
    readCurrent: args.readCurrent,
    targets: args.targets,
    isCancelled: () => args.signal.aborted,
    getCurrentRunInGameOperation: args.getCurrentRunInGameOperation,
    shouldAdopt: (current) => {
      const mismatch = formatStudioDaemonIdentityMismatch(
        args.expectedIdentity,
        identityFromStudioOperationsCurrent(current)
      );
      if (!mismatch) return true;
      args.onRecoveryError(mismatch);
      return false;
    },
    onAdopted: (current) => {
      adopted = true;
      args.onRecovered(current);
    },
    onError: args.onRecoveryError,
  });
  return adopted;
}

/** Reopen subscriptions only. A lost mutation reply never authorizes a second mutation. */
export async function consumeStudioEventStream<Event>(args: {
  signal: AbortSignal;
  open(signal: AbortSignal): Promise<AsyncIterable<Event>>;
  receive(event: Event): Promise<StudioHelloDisposition> | StudioHelloDisposition;
  onUnexpectedEnd(): void;
  waitBeforeReopen?(signal: AbortSignal): Promise<void>;
}) {
  const { signal } = args;
  while (!signal.aborted) {
    let reopen = false;
    try {
      const source = (await args.open(signal))[Symbol.asyncIterator]();
      let closing: Promise<void> | undefined;
      const close = () =>
        (closing ??= Promise.resolve()
          .then(() => source.return?.())
          .then(
            () => undefined,
            () => undefined
          ));
      signal.addEventListener("abort", close, { once: true });
      try {
        while (!signal.aborted) {
          const next = await source.next();
          if (next.done || signal.aborted) break;
          if ((await args.receive(next.value)) === "reopen") {
            reopen = true;
            break;
          }
        }
      } finally {
        signal.removeEventListener("abort", close);
        await close();
      }
    } catch {
      // Report a fixed, public message; transport errors can carry private metadata.
    }
    if (signal.aborted) return;
    if (!reopen) args.onUnexpectedEnd();
    await (args.waitBeforeReopen ?? waitForStudioEventStreamReopen)(signal);
  }
}

/** Invalidation is not a receipt. Read active and retained operations atomically, in stream order. */
export function useStudioEvents(
  args: StudioOperationAdoptionTargets & {
    enabled: boolean;
    onDaemonReady?(daemon: StudioDaemonIdentity): void;
    onInstallationContext?(daemon: StudioDaemonIdentity | null): void;
    invalidateProjectMaps?(): void;
    reconcileSaveDeploy?(current: StudioOperationsCurrent | null): void;
    currentRunInGameOperation?: RunInGameOperationStatus | null;
    setLocalError(message: string | null): void;
    clearLocalError(message: string): void;
  }
) {
  const {
    enabled,
    onDaemonReady,
    onInstallationContext,
    invalidateProjectMaps,
    reconcileSaveDeploy,
    currentRunInGameOperation,
    setRunInGameOperation,
    setSaveDeployOperation,
    markRunInGameToastHandled,
    setLocalError,
    clearLocalError,
  } = args;
  const currentRun = useLatestRef(currentRunInGameOperation ?? null);
  const [studioStart, setStudioStart] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    const errors = createStudioEventRecoveryErrors({ setLocalError, clearLocalError });
    let identity: StudioHelloEvent | undefined;

    void consumeStudioEventStream<StudioEvent>({
      signal,
      open: () => {
        identity = undefined;
        setStudioStart(false);
        onInstallationContext?.(null);
        return orpcClient.studio.eventsWatch({}, { signal });
      },
      receive: async (event) => {
        // An operation invalidates the origin, disabling Start while Current refreshes.
        // Keep the mounted control stable until the stream changes or the read fails.
        onInstallationContext?.(null);
        if (event.type === "hello") {
          setStudioStart(false);
          invalidateProjectMaps?.();
          reconcileSaveDeploy?.(null);
          identity = event;
        }
        if (!identity) return "reopen";
        // Selection belongs to this authenticated stream. Never copy it into request identity.
        const selected = identity.studioStart === true;
        errors.clear("stream");
        const matched = await reconcileStudioOperationsCurrent({
          signal,
          expectedIdentity: identity,
          readCurrent: () => orpcClient.operations.current({}, { signal }),
          targets: { setRunInGameOperation, setSaveDeployOperation, markRunInGameToastHandled },
          getCurrentRunInGameOperation: () => currentRun.current,
          onRecoveryError: (message) => {
            setStudioStart(false);
            invalidateProjectMaps?.();
            reconcileSaveDeploy?.(null);
            errors.set("current", message);
          },
          onRecovered(current) {
            setStudioStart(selected);
            onInstallationContext?.(identityFromStudioOperationsCurrent(current));
            if (event.type === "hello")
              onDaemonReady?.(identityFromStudioOperationsCurrent(current));
            reconcileSaveDeploy?.(current);
            errors.clear("current");
          },
        });
        return matched ? "continue" : "reopen";
      },
      onUnexpectedEnd: () => {
        setStudioStart(false);
        onInstallationContext?.(null);
        invalidateProjectMaps?.();
        reconcileSaveDeploy?.(null);
        errors.set("stream", STUDIO_EVENT_STREAM_ERROR);
      },
    });
    return () => controller.abort();
  }, [
    enabled,
    clearLocalError,
    currentRun,
    markRunInGameToastHandled,
    onDaemonReady,
    onInstallationContext,
    reconcileSaveDeploy,
    setLocalError,
    invalidateProjectMaps,
    setRunInGameOperation,
    setSaveDeployOperation,
  ]);
  return enabled && studioStart;
}
