import { type MutableRefObject, useEffect } from "react";
import type { RunInGameOperationStatus } from "../../features/runInGame/status";
import type { ToastFn } from "./useToast";

/** Recovery marks historical receipts before render. Notify once for a new terminal receipt. */
export function useRunInGameTerminalToast(args: {
  runInGameOperation: RunInGameOperationStatus | null;
  lastRunInGameToastRef: MutableRefObject<string | null>;
  toast: ToastFn;
}): void {
  const { runInGameOperation, lastRunInGameToastRef, toast } = args;

  useEffect(() => {
    if (!runInGameOperation || runInGameOperation.status === "running") return;
    if (lastRunInGameToastRef.current === runInGameOperation.requestId) return;
    lastRunInGameToastRef.current = runInGameOperation.requestId;
    const message =
      runInGameOperation.status === "uncertain"
        ? "Run in Game status unknown. Check the Game bar for diagnostics."
        : `Run in Game ${runInGameOperation.status}: ${runInGameOperation.safeFailureCategory}`;
    toast(message, { variant: "error" });
  }, [lastRunInGameToastRef, runInGameOperation, toast]);
}
