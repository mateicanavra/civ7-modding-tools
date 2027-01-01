import type { HeadlessExecutionEvidence } from "@civ7/adapter";
import type { InspectionView } from "@civ7/mapgen-cartography";
import type { MapHostSetup } from "@civ7/mapgen-catalog/factory";
import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { RecipeDag } from "@civ7/mapgen-core/authoring/recipe-dag";
import type { VizInlineRef, VizLayerEntryV2 } from "@civ7/mapgen-viz";

/** The portable document is the only source of recipe identity, latitude and settings. */
export type BrowserRunInitialSetup = Omit<MapHostSetup, "latitudeBounds">;
export type BrowserRunnerInputs = Readonly<{
  canonicalConfig: MapConfigEnvelope;
  initialSetup: BrowserRunInitialSetup;
  documentGeneration?: number;
}>;

/** A data-only projection of the program that actually finished. Never a runnable plan. */
export type PreviewInputs = Readonly<{
  settings: MapConfigEnvelope["config"];
  steps: readonly { stepId: string; config: Readonly<Record<string, unknown>> }[];
  graph: RecipeDag;
}>;

type BrowserRunStartRequest = BrowserRunnerInputs & {
  type: "run.start";
  runToken: string;
  generation: number;
};

type BrowserRunCancelRequest = {
  type: "run.cancel";
  runToken: string;
  generation: number;
};

export type BrowserRunRequest = BrowserRunStartRequest | BrowserRunCancelRequest;

type BrowserRunStartedEvent = {
  type: "run.started";
  runToken: string;
  generation: number;
  runId: string;
  planFingerprint: string;
};

type BrowserRunProgressEvent = {
  type: "run.progress";
  runToken: string;
  generation: number;
  kind: "step.start" | "step.finish";
  stepId: string;
  stageId: string;
  stepIndex: number;
  durationMs?: number;
};

export type BrowserVizLayerUpsertEvent = {
  type: "viz.layer.upsert";
  runToken: string;
  generation: number;
  layer: VizLayerEntryV2<VizInlineRef>;
};

type BrowserRunFinishedEvent = {
  type: "run.finished";
  evidence: HeadlessExecutionEvidence;
  inspection?: InspectionView;
  inputs?: PreviewInputs;
  runToken: string;
  generation: number;
};

type BrowserRunCanceledEvent = {
  type: "run.canceled";
  runToken: string;
  generation: number;
};

export type BrowserRunErrorEvent = {
  type: "run.error";
  runToken: string;
  generation: number;
  name?: string;
  message: string;
  details?: string;
  stack?: string;
};

export type BrowserRunEvent =
  | BrowserRunStartedEvent
  | BrowserRunProgressEvent
  | BrowserVizLayerUpsertEvent
  | BrowserRunFinishedEvent
  | BrowserRunCanceledEvent
  | BrowserRunErrorEvent;
