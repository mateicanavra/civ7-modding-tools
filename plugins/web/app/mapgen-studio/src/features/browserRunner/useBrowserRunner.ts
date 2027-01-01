import type { HeadlessExecutionEvidence } from "@civ7/adapter";
import type { InspectionView } from "@civ7/mapgen-cartography";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { BrowserRunErrorEvent, BrowserRunnerInputs } from "../../browser-runner/protocol";
import type { VizEvent } from "../../shared/vizEvents";
import { toVizEvent } from "./adapter";
import { formatErrorForUi } from "./errorFormat";
import {
  type AcceptedPreview,
  collectPreviewGrid,
  type PreviewGrids,
  previewImpact,
  sameDocument,
} from "./previewImpact";
import { createWorkerClient } from "./workerClient";

type BrowserRunnerStatus = "idle" | "running" | "finished" | "error";

type BrowserRunnerState = {
  recipeId?: string;
  inspection?: InspectionView;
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

export type UseBrowserRunnerResult = ReturnType<typeof useBrowserRunner>;

// Pins share the accepted worker buffers. Never serialize a map or rerun it to compare.
const pinLimit = 4;
type Previews = {
  current?: AcceptedPreview;
  previous?: AcceptedPreview;
  pins: AcceptedPreview[];
  selected?: number;
  fieldId?: string;
};

function accept(previews: Previews, current?: AcceptedPreview): Previews {
  const prior = previews.current?.request;
  if (!current || !prior || !sameDocument(prior, current.request)) {
    return { current, pins: [] };
  }
  return { ...previews, current, previous: previews.current };
}

function formatRunError(event: BrowserRunErrorEvent): string {
  const parts: string[] = [];
  if (event.name) parts.push(`${event.name}: ${event.message}`);
  else parts.push(event.message);
  if (event.details) parts.push(event.details);
  if (event.stack) parts.push(event.stack);
  return parts.filter(Boolean).join("\n\n");
}

/** Projects events from the current preview into editor state. */
export function useBrowserRunner(args: UseBrowserRunnerArgs) {
  const { enabled, onVizEvent } = args;
  const [client] = useState(createWorkerClient);
  const [previews, setPreviews] = useState<Previews>({ pins: [] });
  const [state, setState] = useState<BrowserRunnerState>({
    status: "idle",
    running: false,
    lastStep: null,
    evidence: null,
    error: null,
  });

  const { current, previous, pins, selected } = previews;
  const reference = pins.find((item) => item.generation === selected);
  const impact = useMemo(() => {
    if (!current || state.status !== "finished") return;
    return previewImpact(current, reference === current ? undefined : (reference ?? previous));
  }, [current, previous, reference, state.status]);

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
              inspection: event.inspection,
              grids,
            };
            setPreviews((last) => accept(last, current));
            setState((prev) => ({
              ...prev,
              status: "finished",
              running: false,
              evidence: event.evidence,
              inspection: event.inspection,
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
    state: { ...state, impact },
    baselines:
      current?.inspection && state.status === "finished"
        ? {
            name: current.request.canonicalConfig.name,
            pins: pins.map(({ generation, request }) => ({
              name: request.canonicalConfig.name,
              generation,
              seed: request.initialSetup.mapSeed,
            })),
            selected,
            fieldId: previews.fieldId,
            chooseField(fieldId: string) {
              setPreviews({ ...previews, fieldId });
            },
            reference: reference !== current ? reference?.inspection : undefined,
            atLimit: pins.length >= pinLimit,
            pin() {
              if (pins.length >= pinLimit || pins.includes(current)) return;
              setPreviews({ ...previews, pins: [...pins, current], selected: current.generation });
            },
            choose(generation: number) {
              if (pins.some((pin) => pin.generation === generation))
                setPreviews({ ...previews, selected: generation });
            },
            remove() {
              const remaining = pins.filter((pin) => pin !== reference);
              setPreviews({
                ...previews,
                pins: remaining,
                selected: remaining.at(-1)?.generation,
                fieldId: remaining.length ? previews.fieldId : undefined,
              });
            },
          }
        : undefined,
    actions: {
      start,
      cancel,
      clearError,
    },
  };
}
