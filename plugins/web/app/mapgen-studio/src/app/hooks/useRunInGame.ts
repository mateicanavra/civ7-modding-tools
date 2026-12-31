import { safe } from "@orpc/client";
import { type MutableRefObject, useCallback, useMemo } from "react";
import { relationForRunInGameOperation } from "../../features/runInGame/clientState";
import { orpcClient } from "../../lib/orpc";
import type { RunState } from "../../stores/runStore";
import { useRunInGameTerminalToast } from "./useRunInGameTerminalToast";
import type { StudioOperations } from "./useStudioOperations";
import type { ToastFn } from "./useToast";

export type RunContext = {
  authoringRevision: number;
  runInGameRunning: StudioOperations["runInGameRunning"];
  saveDeployRunning: StudioOperations["saveDeployRunning"];
  toast: ToastFn;
};

export type UseRunInGameArgs = Pick<RunContext, "authoringRevision" | "toast"> & {
  /** Live run-in-game operation status (owned by `useStudioOperations`). */
  runInGameOperation: StudioOperations["runInGameOperation"];
  /** Session-only run-in-game client snapshot (relation source). */
  runInGameSnapshot: RunState["runInGameSnapshot"];
  /**
   * Host-owned toast-dedupe ref shared with operation recovery. Request IDs are
   * unique, so a new launch never resets a terminal notification already observed.
   */
  lastRunInGameToastRef: MutableRefObject<string | null>;
};

/** Display retained operations and copy their public diagnostics. */
export function useRunInGame({
  authoringRevision,
  runInGameOperation,
  runInGameSnapshot,
  lastRunInGameToastRef,
  toast,
}: UseRunInGameArgs) {
  const runInGameCurrentRelation = useMemo(
    () =>
      relationForRunInGameOperation({
        status: runInGameOperation,
        snapshot: runInGameSnapshot,
        authoringRevision,
      }),
    [authoringRevision, runInGameOperation, runInGameSnapshot]
  );

  useRunInGameTerminalToast({
    runInGameOperation,
    lastRunInGameToastRef,
    toast,
  });

  const copyRunInGameDiagnostics = useCallback(async () => {
    if (!runInGameOperation) return;
    if (runInGameOperation.diagnosticsId === undefined) {
      toast("Run in Game diagnostics are not available yet", { variant: "info" });
      return;
    }
    const { data } = await safe(
      orpcClient.runInGame.diagnostics({ diagnosticsId: runInGameOperation.diagnosticsId })
    );
    if (
      !data?.ok ||
      data.diagnostics.requestId !== runInGameOperation.requestId ||
      data.diagnostics.diagnosticsId !== runInGameOperation.diagnosticsId ||
      data.diagnostics.sections.operation.requestId !== runInGameOperation.requestId ||
      data.diagnostics.sections.operation.diagnosticsId !== runInGameOperation.diagnosticsId
    ) {
      toast(
        data && !data.ok && data.reason === "not-found"
          ? "Run in Game diagnostics were not found."
          : "Run in Game diagnostics are unavailable.",
        { variant: "error" }
      );
      return;
    }
    try {
      // Keep an explicit clipboard allowlist, even if the service adds private evidence.
      const { operation, dispatch } = data.diagnostics.sections;
      const { requestId, diagnosticsId, phase, status } = operation;
      await navigator.clipboard.writeText(
        JSON.stringify(
          {
            requestId,
            diagnosticsId,
            phase,
            status,
            dispatch,
            ...("safeFailureCategory" in operation
              ? { safeFailureCategory: operation.safeFailureCategory }
              : {}),
          },
          null,
          2
        )
      );
      toast("Run in Game diagnostics copied", { variant: "info" });
    } catch {
      toast("Could not copy Run in Game diagnostics.", { variant: "error" });
    }
  }, [runInGameOperation, toast]);

  return {
    runInGameCurrentRelation,
    copyRunInGameDiagnostics,
  };
}
