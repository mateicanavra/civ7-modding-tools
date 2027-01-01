import type { HeadlessExecutionEvidence } from "@civ7/adapter";
import type { InspectionView } from "@civ7/mapgen-cartography";
import type { PreviewImpact } from "@civ7/mapgen-studio-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BrowserRunErrorEvent, BrowserRunnerInputs } from "../../browser-runner/protocol";
import type { VizEvent } from "../../shared/vizEvents";
import { toVizEvent } from "./adapter";
import { formatErrorForUi } from "./errorFormat";
import {
  type AcceptedPreview,
  collectPreviewGrid,
  type PreviewGrids,
  previewImpact,
} from "./previewImpact";
import { createWorkerClient } from "./workerClient";

type BrowserRunnerStatus = "idle" | "running" | "finished" | "error";

type BrowserRunnerState = {
  recipeId?: string;
  inspection?: InspectionView;
  impact?: PreviewImpact;
  generation?: number;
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
  const previous = useRef<AcceptedPreview | undefined>(undefined);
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
        recipeId: inputs.canonicalConfig.recipe,
        status: "running",
        running: true,
        lastStep: null,
        evidence: null,
        error: null,
      });

      const grids: PreviewGrids = new Map();
      client.start(inputs, {
        onEvent: (event) => {
          onVizEvent(toVizEvent(event));

          if (event.type === "viz.layer.upsert") collectPreviewGrid(grids, event.layer);

          if (event.type === "run.progress" && event.kind === "step.start") {
            setState((prev) => ({
              ...prev,
              lastStep: { stepId: event.stepId, stepIndex: event.stepIndex },
            }));
            return;
          }

          if (event.type === "run.finished") {
            // workerClient has already rejected canceled, stale and foreign generations.
            const current = event.inputs && {
              request: inputs,
              inputs: event.inputs,
              generation: event.generation,
              selection: event.inspection?.selection,
              grids,
            };
            const prior = previous.current;
            previous.current = current;
            const impact = current && previewImpact(current, prior);
            setState((prev) => ({
              ...prev,
              status: "finished",
              running: false,
              evidence: event.evidence,
              inspection: event.inspection,
              impact,
              generation: event.generation,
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
    // Disabling the editor also cancels its active worker generation.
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
