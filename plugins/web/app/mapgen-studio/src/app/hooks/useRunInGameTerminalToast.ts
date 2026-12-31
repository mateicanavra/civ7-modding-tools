import { type MutableRefObject, useEffect } from "react";
import type { RunInGameOperationStatus } from "../../features/runInGame/status";
import type { ToastFn } from "./useToast";

/** Recovery marks historical receipts before render. Notify once for a new failure or cancellation. */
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
    // The Game bar keeps the warning visible. A shared result may be another caller’s.
    if (runInGameOperation.status === "cancelled")
      toast("Run in Game cancelled.", { variant: "info" });
    if (runInGameOperation.status === "failed")
      toast("Run in Game failed. Check the Game bar for details.", { variant: "error" });
  }, [lastRunInGameToastRef, runInGameOperation, toast]);
}
