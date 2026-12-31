import type { HeadlessExecutionEvidence } from "@civ7/adapter";
import { useCallback, useEffect, useState } from "react";
import type { BrowserRunErrorEvent, BrowserRunInitialSetup } from "../../browser-runner/protocol";
import type { VizEvent } from "../../shared/vizEvents";
import { toVizEvent } from "./adapter";
import { formatErrorForUi } from "./errorFormat";
import { createWorkerClient } from "./workerClient";

type BrowserRunnerStatus = "idle" | "running" | "finished" | "error";

type BrowserRunnerInputs = BrowserRunInitialSetup & {
  recipeId: string;
  pipelineConfig: unknown;
};

type BrowserRunnerState = {
  status: BrowserRunnerStatus;
  running: boolean;
  lastStep: { stepId: string; stepIndex: number } | null;
  evidence: HeadlessExecutionEvidence | null;
  error: string | null;
};

export type BrowserRunnerActions = {
  start(inputs: BrowserRunnerInputs): void;
  cancel(): void;
  clearError(): void;
};

export type UseBrowserRunnerArgs = {
  enabled: boolean;
  onVizEvent(event: VizEvent): void;
};

export type UseBrowserRunnerResult = {
  state: BrowserRunnerState;
  actions: BrowserRunnerActions;
};

function formatRunError(event: BrowserRunErrorEvent): string {
  const parts: string[] = [];
  if (event.name) parts.push(`${event.name}: ${event.message}`);
  else parts.push(event.message);
  if (event.details) parts.push(event.details);
  if (event.stack) parts.push(event.stack);
  return parts.filter(Boolean).join("\n\n");
}

/** Projects events from the current preview into editor state. */
export function useBrowserRunner(args: UseBrowserRunnerArgs): UseBrowserRunnerResult {
  const { enabled, onVizEvent } = args;
  const [client] = useState(createWorkerClient);
  const [state, setState] = useState<BrowserRunnerState>({
    status: "idle",
    running: false,
    lastStep: null,
    evidence: null,
    error: null,
  });

  const clearError = useCallback(() => {
    setState((prev) => ({
      ...prev,
      error: null,
      status: prev.running ? "running" : "idle",
    }));
  }, []);

  const cancel = useCallback(() => {
    client.cancel();
    onVizEvent({ type: "run.canceled" });
    setState((prev) => ({
      ...prev,
      running: false,
      status: prev.error ? "error" : "idle",
      lastStep: null,
      evidence: null,
    }));
  }, [client, onVizEvent]);

  const start = useCallback(
    (inputs: BrowserRunnerInputs) => {
      setState({
        status: "running",
        running: true,
        lastStep: null,
        evidence: null,
        error: null,
      });

      const request = {
        recipeId: inputs.recipeId,
        initialSetup: {
          mapSeed: inputs.mapSeed,
          gameSeed: inputs.gameSeed,
          mapSizeId: inputs.mapSizeId,
          dimensions: inputs.dimensions,
          latitudeBounds: inputs.latitudeBounds,
          aliveMajorPlayerIds: inputs.aliveMajorPlayerIds,
          options: inputs.options,
        },
        pipelineConfig: inputs.pipelineConfig,
      };

      client.start(request, {
        onEvent: (event) => {
          onVizEvent(toVizEvent(event));

          if (event.type === "run.progress" && event.kind === "step.start") {
            setState((prev) => ({
              ...prev,
              lastStep: { stepId: event.stepId, stepIndex: event.stepIndex },
            }));
            return;
          }

          if (event.type === "run.finished") {
            setState((prev) => ({
              ...prev,
              status: "finished",
              running: false,
              evidence: event.evidence,
            }));
            return;
          }

          if (event.type === "run.canceled") {
            setState((prev) => ({
              ...prev,
              status: "idle",
              running: false,
              lastStep: null,
            }));
            return;
          }

          if (event.type === "run.error") {
            setState((prev) => ({
              ...prev,
              status: "error",
              running: false,
              error: formatRunError(event),
            }));
            return;
          }
        },
        onError: (error) => {
          console.error("BrowserRunner worker error", error);
          const message = formatErrorForUi(error);
          onVizEvent({ type: "run.error", message });
          setState((prev) => ({
            ...prev,
            status: "error",
            running: false,
            error: message,
          }));
        },
      });
    },
    [client, onVizEvent]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- This effect synchronizes an external resource: when the runner is disabled it aborts any in-flight worker generation via `cancel()`. The setState inside `cancel` is incidental to that teardown and has no render-derivable equivalent, so this is a legitimate effect.
    if (!enabled) cancel();
  }, [enabled, cancel]);

  useEffect(() => client.terminate, [client]);

  return {
    state,
    actions: {
      start,
      cancel,
      clearError,
    },
  };
}
