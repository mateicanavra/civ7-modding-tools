import type { InspectionView } from "@civ7/mapgen-cartography";
import { affectedSteps } from "@civ7/mapgen-core/authoring/recipe-dag";
import { compareGridValues } from "@civ7/mapgen-core/lib/grid";
import type { PreviewImpact } from "@civ7/mapgen-studio-ui";
import {
  expectedVizBinaryByteLength,
  type VizBinarySource,
  type VizGridLayerEntryV2,
  type VizInlineRef,
  type VizLayerEntryV2,
} from "@civ7/mapgen-viz";
import { Value } from "typebox/value";
import type { BrowserRunnerInputs, PreviewInputs } from "../../browser-runner/protocol";
import { getRecipeArtifacts } from "../../recipes/catalog";
import { decodeScalarArray } from "../viz/decodeScalarArray";

type Grid = VizGridLayerEntryV2<VizInlineRef>;
export type PreviewGrids = Map<string, Grid>;

/** Keep the latest default tile layer per key, sharing its buffer with the viewer. */
export function collectPreviewGrid(grids: PreviewGrids, layer: VizLayerEntryV2<VizInlineRef>) {
  if (
    layer.kind === "grid" &&
    layer.spaceId.startsWith("tile.") &&
    (layer.meta?.visibility ?? "default") === "default"
  )
    grids.set(layer.layerKey, layer);
}
export type AcceptedPreview = {
  request: BrowserRunnerInputs;
  generation: number;
  inputs: PreviewInputs;
  selection?: InspectionView["selection"];
  inspection?: InspectionView;
  grids: PreviewGrids;
};

export type FieldPair = {
  id: string;
  label: string;
  changed: number;
  before: VizBinarySource;
  after: VizBinarySource;
  meta: Grid["meta"];
  scale?: Grid["field"]["valueSpec"];
  maxDelta: number;
};

export type SpatialComparison = {
  before: InspectionView;
  fields: FieldPair[];
  generation: number;
  edits: NonNullable<PreviewImpact["comparison"]>["edits"];
};

/** Pins belong to one open draft. Measuring changes also requires matching setup and graph. */
export function sameDocument(a: BrowserRunnerInputs, b: BrowserRunnerInputs) {
  return (
    a.documentGeneration === b.documentGeneration &&
    a.canonicalConfig.recipe === b.canonicalConfig.recipe &&
    a.canonicalConfig.id === b.canonicalConfig.id
  );
}

function comparable(a: AcceptedPreview, b: AcceptedPreview) {
  const left = a.request.canonicalConfig;
  const right = b.request.canonicalConfig;
  return (
    sameDocument(a.request, b.request) &&
    Value.Equal(left.latitudeBounds, right.latitudeBounds) &&
    Value.Equal(a.request.initialSetup, b.request.initialSetup) &&
    Value.Equal(a.inputs.graph, b.inputs.graph)
  );
}

function edits(before: unknown, after: unknown) {
  return Value.Diff(before, after).map((edit) => ({
    path: Value.Pointer.Fragments(edit.path).join("."),
    before:
      edit.type === "insert" ? "Absent" : JSON.stringify(Value.Pointer.Get(before, edit.path)),
    after: edit.type === "delete" ? "Absent" : JSON.stringify(edit.value),
  }));
}

function readGrid(layer: Grid) {
  const layout = {
    kind: "grid-values",
    format: layer.field.format,
    ...layer.dims,
  } as const;
  const { buffer } = layer.field.data;
  if (buffer.byteLength !== expectedVizBinaryByteLength(layout)) return null;
  return decodeScalarArray(buffer, layout, layer.layerKey);
}

/** The streams share their buffers with the viewer. Missing evidence is never a match. */
function measured(a: AcceptedPreview, b: AcceptedPreview, pairs: FieldPair[]) {
  const { dimensions } = b.request.initialSetup;
  const ids = new Set([...a.grids.keys(), ...b.grids.keys()]);
  return Array.from(ids, (id) => {
    const left = a.grids.get(id);
    const right = b.grids.get(id);
    const layer = right ?? a.grids.get(id)!;
    const label = layer.meta?.label ?? layer.dataTypeKey;
    const aligned =
      left &&
      right &&
      left.stepId === right.stepId &&
      left.dataTypeKey === right.dataTypeKey &&
      left.variantKey === right.variantKey &&
      left.spaceId === right.spaceId &&
      left.field.format === right.field.format &&
      Value.Equal(left.field.valueSpec, right.field.valueSpec) &&
      Value.Equal(left.meta?.categories, right.meta?.categories) &&
      Value.Equal(left.dims, dimensions) &&
      Value.Equal(right.dims, dimensions);
    const before = aligned && readGrid(left);
    const after = aligned && readGrid(right);
    if (!before || !after) return { id, label, changed: null };
    const { hamming: changed, maxAbsDiff } = compareGridValues(before, after);
    if (layer.spaceId === "tile.hexOddR" && a.inspection && b.inspection) {
      pairs.push({
        id,
        label,
        changed,
        before,
        after,
        meta: layer.meta,
        scale: layer.field.valueSpec,
        maxDelta: maxAbsDiff ?? 0,
      });
    }
    return { id, label, changed };
  }).sort((a, b) => (b.changed ?? -1) - (a.changed ?? -1));
}

/** Describe one accepted preview. Compare inputs and grids only within the same document, graph and setup. */
export function previewImpact(
  current: AcceptedPreview,
  prior?: AcceptedPreview
): PreviewImpact & { spatial?: SpatialComparison } {
  const {
    request,
    inputs: { graph, steps, settings },
  } = current;
  const { mapSeed, gameSeed, dimensions } = request.initialSetup;
  const { uiMeta, configSchema, layerHints } = getRecipeArtifacts(request.canonicalConfig.recipe);
  const title = (key: string) => {
    const label = Value.Pointer.Get(
      configSchema,
      "/properties/" + Value.Pointer.EncodeFragment(key) + "/title"
    );
    return typeof label === "string" ? label : key;
  };
  const names = new Map(
    graph.stages.flatMap((stage) =>
      stage.steps.map((node) => [node.fullStepId, node.stageId + "." + node.stepId] as const)
    )
  );
  const name = (id: string) => names.get(id) ?? id;
  const reach = (direct: Set<string>) =>
    affectedSteps(graph, direct).map((node) => ({
      step: node.stageId + "." + node.stepId,
      outputs: node.artifactProvides.map((a) => a.name),
    }));
  // Only one-segment paths are shared control declarations. A staged recipe's
  // focus path is a navigation hint, not evidence of how a knob compiles.
  const bindings = new Map<string, Set<string>>();
  for (const stage of uiMeta.stages)
    for (const step of stage.steps) {
      for (const path of step.settingsPaths) {
        if (path.length !== 1) continue;
        const key = path[0];
        if (!Object.hasOwn(settings, key)) continue;
        const readers = bindings.get(key) ?? new Set<string>();
        readers.add(step.fullStepId);
        bindings.set(key, readers);
      }
    }
  const report: PreviewImpact = {
    mapSeed,
    gameSeed,
    tiles: dimensions.width * dimensions.height,
    generation: current.generation,
    selection: current.selection,
    controls: Array.from(bindings, ([key, readers]) => ({
      label: title(key),
      value: JSON.stringify(settings[key]),
      readers: [...readers].map(name),
      reach: reach(readers),
    })),
  };
  if (!prior || !comparable(prior, current)) return report;
  const old = new Map(prior.inputs.steps.map((node) => [node.stepId, node.config]));
  if (old.size !== steps.length || steps.some((node) => !old.has(node.stepId))) return report;
  const changed = new Set<string>();
  const inputs = steps.flatMap((node) => {
    const before = old.get(node.stepId);
    if (Value.Equal(before, node.config)) return [];
    const delta = edits(before, node.config);
    if (!delta.length) return [];
    changed.add(node.stepId);
    return [
      { step: name(node.stepId), edits: delta, resolved: JSON.stringify(node.config, null, 2) },
    ];
  });
  const pairs: FieldPair[] = [];
  report.comparison = {
    generation: prior.generation,
    selection: prior.selection,
    edits: edits(prior.inputs.settings, settings).map((edit) => ({
      ...edit,
      path: title(edit.path),
    })),
    inputs,
    reach: reach(changed),
    fields: measured(prior, current, pairs),
  };
  const before = prior.inspection;
  const after = current.inspection;
  if (
    before &&
    after &&
    pairs.length &&
    before.grid.wrap === after.grid.wrap &&
    [before.grid, after.grid].every(
      (grid) => grid.width === dimensions.width && grid.height === dimensions.height
    )
  ) {
    const order = layerHints?.comparisonOrder ?? [];
    const rank = (field: FieldPair) => {
      const index = order.indexOf(current.grids.get(field.id)!.dataTypeKey);
      return index < 0 ? order.length : index;
    };
    pairs.sort(
      (a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label) || a.id.localeCompare(b.id)
    );
    return {
      ...report,
      spatial: {
        before,
        fields: pairs,
        generation: prior.generation,
        edits: report.comparison.edits,
      },
    };
  }
  return report;
}
