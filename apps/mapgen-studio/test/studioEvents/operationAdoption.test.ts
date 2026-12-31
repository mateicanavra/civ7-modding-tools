import { describe, expect, test, vi } from "vitest";
import {
  consumeStudioEventStream,
  createStudioEventRecoveryErrors,
  reconcileStudioOperationsCurrent,
} from "@/app/hooks/useStudioEvents";
import {
  adoptStudioOperationsCurrent,
  mergeRunInGameOperation,
  mergeSaveDeployOperation,
  readAndAdoptStudioOperationsCurrent,
  type StudioOperationStateUpdate,
} from "@/app/operationAdoption";
import {
  formatStudioDaemonIdentityMismatch,
  identityFromStudioOperationsCurrent,
  sameStudioDaemonIdentity,
  studioBusyGateMessage,
} from "@/app/studioEventRecovery";
import type { MapConfigSaveDeployStatus } from "@/features/mapConfigSave/status";
import type { RunInGameOperationStatus } from "@/features/runInGame/status";
import type { StudioEvent, StudioOperationsCurrent } from "@/lib/orpc";
import { completeStatus } from "../mapConfigSave/fixtures";
import { uncertainRun } from "../runInGame/fixtures";

describe("Studio event operation adoption", () => {
  test("adopts active daemon current operations without marking terminal toasts", () => {
    const state = adoptionState();

    adoptStudioOperationsCurrent(
      currentOperations({
        runInGame: {
          active: runningRunStatus({ requestId: "run-1", phase: "deploying" }),
          recent: [],
        },
        saveDeploy: {
          active: null,
          recent: [
            {
              ok: true,
              requestId: "save-1",
              phase: "complete",
              status: "complete",
              saved: true,
              deployed: true,
              recoveryActions: [],
            },
          ],
        },
      }),
      state.targets
    );

    expect(state.readRunInGame()?.requestId).toBe("run-1");
    expect(state.readSaveDeploy()?.requestId).toBe("save-1");
    expect(state.handledRunInGameToasts).toEqual([]);
  });

  test("adopts retained terminal current operations as recent display state", () => {
    const state = adoptionState();

    adoptStudioOperationsCurrent(
      currentOperations({
        runInGame: {
          active: null,
          recent: [uncertainRun("run-terminal")],
        },
      }),
      state.targets
    );

    expect(state.readRunInGame()?.requestId).toBe("run-terminal");
    expect(state.handledRunInGameToasts).toEqual(["run-terminal"]);
  });

  test("missed terminal event recovery adopts daemon terminal current over local running state", () => {
    const state = adoptionState({
      runInGame: runningRunStatus({
        requestId: "run-missed-terminal",
        phase: "starting-game",
      }),
    });

    adoptStudioOperationsCurrent(
      currentOperations({
        observedAt: "2026-06-13T00:00:05.000Z",
        runInGame: {
          active: null,
          recent: [
            failedRunStatus({
              requestId: "run-missed-terminal",
              diagnosticsId: "run-diagnostics-missed-terminal",
              safeFailureCategory: "runtime-control",
            }),
          ],
        },
      }),
      state.targets,
      {
        currentRunInGameOperation: state.readRunInGame(),
      }
    );

    expect(state.readRunInGame()).toMatchObject({
      requestId: "run-missed-terminal",
      status: "failed",
      phase: "failed",
      diagnosticsId: "run-diagnostics-missed-terminal",
      safeFailureCategory: "runtime-control",
    });
    expect(state.handledRunInGameToasts).toEqual([]);
  });

  test("browser reload adoption displays daemon active and terminal state without replaying start", async () => {
    const state = adoptionState();
    const currentReads: StudioOperationsCurrent[] = [
      currentOperations({
        runInGame: {
          active: runningRunStatus({
            requestId: "run-reload-active",
            phase: "deploying",
          }),
          recent: [],
        },
      }),
      currentOperations({
        observedAt: "2026-06-13T00:00:04.000Z",
        runInGame: {
          active: null,
          recent: [uncertainRun("run-reload-terminal")],
        },
      }),
    ];
    let readIndex = 0;

    await readAndAdoptStudioOperationsCurrent({
      readCurrent: async () => currentReads[readIndex++] ?? currentOperations(),
      targets: state.targets,
      onError: () => {
        throw new Error("unexpected reload current read failure");
      },
    });

    expect(state.readRunInGame()).toMatchObject({
      requestId: "run-reload-active",
      status: "running",
      phase: "deploying",
    });

    await readAndAdoptStudioOperationsCurrent({
      readCurrent: async () => currentReads[readIndex++] ?? currentOperations(),
      targets: state.targets,
      getCurrentRunInGameOperation: state.readRunInGame,
      onError: () => {
        throw new Error("unexpected reload terminal current read failure");
      },
    });

    expect(state.readRunInGame()).toMatchObject({
      requestId: "run-reload-terminal",
      status: "uncertain",
      phase: "uncertain",
      safeFailureCategory: "attribution",
    });
    expect(readIndex).toBe(2);
    expect(state.handledRunInGameToasts).toEqual(["run-reload-terminal"]);
  });

  test("event stream reconciliation does not use terminal state as proof a toast fired", async () => {
    const state = adoptionState({
      runInGame: runningRunStatus({
        requestId: "run-reconnect",
        phase: "observing-runtime",
      }),
    });
    let adopted = 0;

    await readAndAdoptStudioOperationsCurrent({
      readCurrent: async () =>
        currentOperations({
          observedAt: "2026-06-13T00:00:05.000Z",
          runInGame: {
            active: null,
            recent: [uncertainRun("run-reconnect")],
          },
        }),
      targets: state.targets,
      getCurrentRunInGameOperation: state.readRunInGame,
      onAdopted: () => {
        adopted += 1;
      },
      onError: () => {
        throw new Error("unexpected reconnect current read failure");
      },
    });

    await readAndAdoptStudioOperationsCurrent({
      readCurrent: async () =>
        currentOperations({
          observedAt: "2026-06-13T00:00:06.000Z",
          runInGame: {
            active: null,
            recent: [uncertainRun("run-reconnect")],
          },
        }),
      targets: state.targets,
      getCurrentRunInGameOperation: state.readRunInGame,
      onAdopted: () => {
        adopted += 1;
      },
      onError: () => {
        throw new Error("unexpected second reconnect current read failure");
      },
    });

    expect(state.readRunInGame()).toMatchObject({
      requestId: "run-reconnect",
      status: "uncertain",
      phase: "uncertain",
      safeFailureCategory: "attribution",
    });
    expect(adopted).toBe(2);
    expect(state.handledRunInGameToasts).toEqual([]);
  });

  test("clears stale displayed operations when daemon current truth is empty", () => {
    const state = adoptionState({
      runInGame: runningRunStatus({
        requestId: "stale-run",
        phase: "generating-artifacts",
      }),
      saveDeploy: {
        ok: true,
        requestId: "stale-save",
        phase: "deploying",
        status: "running",
        recoveryActions: ["retry-status"],
      },
    });

    adoptStudioOperationsCurrent(currentOperations(), state.targets);

    expect(state.readRunInGame()).toBeNull();
    expect(state.readSaveDeploy()).toBeNull();
  });

  test("treats an empty registry snapshot as current truth over displayed local state", () => {
    const state = adoptionState({
      runInGame: failedRunStatus({
        requestId: "run-local-failed",
      }),
    });

    adoptStudioOperationsCurrent(currentOperations(), state.targets, {
      currentRunInGameOperation: state.readRunInGame(),
    });

    expect(state.readRunInGame()).toBeNull();
  });

  test("adopts daemon recent terminal Run in Game status over displayed local terminal state", () => {
    const state = adoptionState({
      runInGame: failedRunStatus({
        requestId: "run-local-failed",
      }),
    });

    adoptStudioOperationsCurrent(
      currentOperations({
        observedAt: "2026-06-13T00:00:06.000Z",
        runInGame: {
          active: null,
          recent: [uncertainRun("daemon-terminal")],
        },
      }),
      state.targets,
      {
        currentRunInGameOperation: state.readRunInGame(),
      }
    );

    expect(state.readRunInGame()?.requestId).toBe("daemon-terminal");
  });

  test("adopts daemon active current operation over displayed local terminal state", () => {
    const state = adoptionState({
      runInGame: failedRunStatus({
        requestId: "run-local-failed",
      }),
    });

    adoptStudioOperationsCurrent(
      currentOperations({
        observedAt: "2026-06-13T00:00:06.000Z",
        runInGame: {
          active: runningRunStatus({
            requestId: "run-daemon-active",
            phase: "deploying",
          }),
          recent: [],
        },
      }),
      state.targets,
      {
        currentRunInGameOperation: state.readRunInGame(),
      }
    );

    expect(state.readRunInGame()?.requestId).toBe("run-daemon-active");
  });

  test("shell boot adoption reads daemon current exactly once", async () => {
    const state = adoptionState();
    let currentReads = 0;

    await readAndAdoptStudioOperationsCurrent({
      readCurrent: async () => {
        currentReads += 1;
        return currentOperations({
          runInGame: {
            active: runningRunStatus({ requestId: "run-active", phase: "starting-game" }),
            recent: [],
          },
        });
      },
      targets: state.targets,
      onError: () => {
        throw new Error("unexpected current read failure");
      },
    });

    expect(currentReads).toBe(1);
    expect(state.readRunInGame()?.requestId).toBe("run-active");
  });

  test("current adoption does not let in-flight local status override registry sequencing", async () => {
    const state = adoptionState();
    let localOperation: RunInGameOperationStatus | null = null;
    const currentRead = Promise.resolve(currentOperations());

    const read = readAndAdoptStudioOperationsCurrent({
      readCurrent: () => currentRead,
      targets: state.targets,
      getCurrentRunInGameOperation: () => localOperation,
      onError: () => {
        throw new Error("unexpected current read failure");
      },
    });

    localOperation = failedRunStatus({
      requestId: "run-local-after-read-start",
    });
    await read;

    expect(state.readRunInGame()).toBeNull();
  });

  test("classifies stream recovery, daemon identity mismatch, and busy gates", async () => {
    const hello = {
      type: "hello",
      serverInstanceId: "studio-a",
      serverStartedAt: "2026-06-13T00:00:00.000Z",
      observedAt: "2026-06-13T00:00:01.000Z",
    } satisfies StudioEvent;
    const current = currentOperations({
      serverInstanceId: "studio-a",
      serverStartedAt: "2026-06-13T00:00:00.000Z",
    });
    const restarted = currentOperations({
      serverInstanceId: "studio-b",
      serverStartedAt: "2026-06-13T00:00:02.000Z",
    });

    const onError = vi.fn();
    await readAndAdoptStudioOperationsCurrent({
      readCurrent: async () => {
        throw new Error("private-sentinel");
      },
      targets: {
        setSaveDeployOperation: vi.fn(),
        setRunInGameOperation: vi.fn(),
        markRunInGameToastHandled: vi.fn(),
      },
      onError,
    });
    expect(onError.mock.calls).toEqual([["Unable to read current Studio operations"]]);
    expect(sameStudioDaemonIdentity(identityFromStudioOperationsCurrent(current), hello)).toBe(
      true
    );
    expect(
      formatStudioDaemonIdentityMismatch(hello, identityFromStudioOperationsCurrent(restarted))
    ).toContain("refused mismatched daemon state");
    expect(studioBusyGateMessage({ subject: "Game controls", runInGameRunning: true })).toBe(
      "Game controls are paused while Run in Game is running."
    );
  });

  test("keeps current-recovery errors visible when pushed events recover the stream lane", () => {
    const visible: string[] = [];
    const cleared: string[] = [];
    const errors = createStudioEventRecoveryErrors({
      setLocalError: (message) => visible.push(message),
      clearLocalError: (message) => cleared.push(message),
    });

    errors.set("stream", "stream retrying");
    errors.set("current", "current daemon identity mismatched");
    errors.clear("stream");

    expect(visible).toEqual(["stream retrying", "current daemon identity mismatched"]);
    expect(cleared).toEqual([]);

    errors.clear("current");
    expect(cleared).toEqual(["current daemon identity mismatched"]);
  });

  test("a delayed current read cannot reopen the same Run or hide an independent Save", () => {
    const terminal = uncertainRun("run-late");
    const state = adoptionState({ runInGame: terminal });
    adoptStudioOperationsCurrent(
      currentOperations({
        runInGame: { active: runningRunStatus({ requestId: terminal.requestId }), recent: [] },
        saveDeploy: { active: null, recent: [completeStatus("save-late")] },
      }),
      state.targets
    );

    expect(state.readRunInGame()).toEqual(terminal);
    expect(state.readSaveDeploy()?.status).toBe("complete");
    expect(state.handledRunInGameToasts).toEqual([]);
  });

  test("same-request terminal operations cannot regress to older running observations", () => {
    const runTerminal = uncertainRun("run-monotonic");
    const saveTerminal: MapConfigSaveDeployStatus = {
      ok: true,
      requestId: "save-monotonic",
      phase: "complete",
      status: "complete",
      saved: true,
      deployed: true,
      recoveryActions: [],
    };

    expect(
      mergeRunInGameOperation(
        runTerminal,
        runningRunStatus({ requestId: "run-monotonic", phase: "starting-game" })
      )
    ).toBe(runTerminal);
    expect(
      mergeRunInGameOperation(runTerminal, failedRunStatus({ requestId: "run-monotonic" }))
    ).toBe(runTerminal);
    expect(
      mergeSaveDeployOperation(saveTerminal, {
        ok: true,
        requestId: "save-monotonic",
        phase: "deploying",
        status: "running",
        saved: true,
        deployed: false,
        recoveryActions: ["retry-status"],
      })
    ).toBe(saveTerminal);
    expect(
      mergeSaveDeployOperation(saveTerminal, {
        ok: false,
        requestId: "save-monotonic",
        phase: "failed",
        status: "failed",
        saved: true,
        deployed: false,
        safeFailureCategory: "deployment",
        recoveryActions: ["inspect-deploy-output"],
      })
    ).toMatchObject({ status: "failed" });

    const runningSave: MapConfigSaveDeployStatus = {
      ok: true,
      requestId: "save-monotonic",
      phase: "deploying",
      status: "running",
      saved: true,
      deployed: false,
      recoveryActions: ["retry-status"],
    };
    expect(mergeSaveDeployOperation(runningSave, saveTerminal)).toBe(saveTerminal);
  });

  test("closes each source once, reopens after error or clean completion and stops on abort", async () => {
    const controller = new AbortController();
    const close = vi.fn(async () => ({ done: true as const, value: undefined }));
    const onUnexpectedEnd = vi.fn();
    let opens = 0;
    await consumeStudioEventStream<number>({
      signal: controller.signal,
      open: async () => {
        opens++;
        if (opens === 1) throw new Error("not public");
        return {
          [Symbol.asyncIterator]() {
            return { return: close, next: async () => ({ done: opens === 2, value: opens }) };
          },
        };
      },
      receive: (value) => {
        expect(value).toBe(3);
        controller.abort();
        return "continue";
      },
      waitBeforeReopen: async () => {},
      onUnexpectedEnd,
    });
    expect(opens).toBe(3);
    expect(close).toHaveBeenCalledTimes(2);
    expect(onUnexpectedEnd.mock.calls).toEqual([[], []]);
  });

  test("a mismatched daemon cannot settle a draft", async () => {
    const state = adoptionState();
    const onRecovered = vi.fn();
    expect(
      await reconcileStudioOperationsCurrent({
        signal: new AbortController().signal,
        expectedIdentity: { serverInstanceId: "old", serverStartedAt: "then" },
        readCurrent: async () => currentOperations(),
        targets: state.targets,
        getCurrentRunInGameOperation: () => null,
        onRecoveryError: vi.fn(),
        onRecovered,
      })
    ).toBe(false);
    expect(onRecovered).not.toHaveBeenCalled();
  });
});

function adoptionState(initial?: {
  runInGame?: RunInGameOperationStatus | null;
  saveDeploy?: MapConfigSaveDeployStatus | null;
}) {
  let runInGame = initial?.runInGame ?? null;
  let saveDeploy = initial?.saveDeploy ?? null;
  const handledRunInGameToasts: string[] = [];
  return {
    readRunInGame: () => runInGame,
    readSaveDeploy: () => saveDeploy,
    handledRunInGameToasts,
    targets: {
      setRunInGameOperation(update: StudioOperationStateUpdate<RunInGameOperationStatus>) {
        runInGame = applyOperationUpdate(runInGame, update);
      },
      setSaveDeployOperation(update: StudioOperationStateUpdate<MapConfigSaveDeployStatus>) {
        saveDeploy = applyOperationUpdate(saveDeploy, update);
      },
      markRunInGameToastHandled(requestId: string) {
        handledRunInGameToasts.push(requestId);
      },
    },
  };
}

function applyOperationUpdate<Operation>(
  current: Operation | null,
  update: StudioOperationStateUpdate<Operation>
): Operation | null {
  return typeof update === "function"
    ? (update as (value: Operation | null) => Operation | null)(current)
    : update;
}

type RunInGameRunningStatus = Extract<RunInGameOperationStatus, { status: "running" }>;
type RunInGameFailedStatus = Extract<RunInGameOperationStatus, { status: "failed" }>;

function runningRunStatus(
  overrides: Partial<RunInGameRunningStatus> & Pick<RunInGameRunningStatus, "requestId">
): RunInGameRunningStatus {
  return {
    diagnosticsId: `details-${overrides.requestId}`,
    status: "running",
    phase: "observing-runtime",
    recoveryActions: ["retry-status"],
    ...overrides,
  };
}

function failedRunStatus(
  overrides: Partial<RunInGameFailedStatus> & Pick<RunInGameFailedStatus, "requestId">
): RunInGameFailedStatus {
  return {
    diagnosticsId: `details-${overrides.requestId}`,
    status: "failed",
    phase: "failed",
    safeFailureCategory: "runtime-control",
    recoveryActions: ["copy-diagnostics"],
    ...overrides,
  };
}

function currentOperations(overrides?: Partial<StudioOperationsCurrent>): StudioOperationsCurrent {
  const current: StudioOperationsCurrent = {
    ok: true,
    serverInstanceId: "studio-test",
    serverStartedAt: "2026-06-13T00:00:00.000Z",
    observedAt: "2026-06-13T00:00:00.000Z",
    runInGame: {
      active: null,
      recent: [],
    },
    saveDeploy: {
      active: null,
      recent: [],
    },
    ...overrides,
  };
  return current;
}

test("a settled result supersedes only the matching provisional uncertainty", () => {
  const pending = uncertainRun("request");
  const finished = { ...pending, settled: true as const, host: "unknown" as const };
  expect(mergeRunInGameOperation(pending, finished)).toBe(finished);
  expect(mergeRunInGameOperation(finished, pending)).toBe(finished);
  expect(mergeRunInGameOperation(pending, { ...finished, diagnosticsId: "different" })).toBe(
    pending
  );
});
