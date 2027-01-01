import {
  assertVizBinaryByteLength,
  type VizLayerEntryV2,
  type VizLayerKind,
  type VizLayerVisibility,
  type VizManifestV2,
  type VizScalarFormat,
  type VizSpaceId,
} from "@civ7/mapgen-viz";

type RiverLakeInspectorLane =
  | "hydrology"
  | "projection"
  | "terrain-readback"
  | "metadata-readback"
  | "lakes"
  | "floodplains"
  | "rendered"
  | "acceptance";

type RiverLakeInspectorEvidenceClass =
  | "hydrology-model"
  | "projection-plan"
  | "terrain-readback"
  | "metadata-readback"
  | "lake-final"
  | "floodplain-active"
  | "studio-visible"
  | "civ-rendered"
  | "product-acceptance";

type RiverLakeInspectorClaimStatus = "available" | "pass" | "fail" | "unresolved" | "out-of-scope";

type RiverLakeInspectorMaskCategory =
  | "physical-river-model"
  | "navigable-projection"
  | "engine-terrain-readback"
  | "engine-metadata-readback"
  | "lake-plan-readback"
  | "floodplain-intent"
  | "floodplain-apply"
  | "mismatch-debug"
  | "evidence-only";

type RiverLakeInspectorPalette = Readonly<{
  paletteId: string;
  label: string;
  activeColor: string;
  inactiveColor: string;
  debugColor: string;
}>;

type RiverLakeInspectorMaskPresentation = Readonly<{
  category: RiverLakeInspectorMaskCategory;
  categoryLabel: string;
  palette: RiverLakeInspectorPalette;
}>;

type RiverLakeInspectorDisplayStatus =
  | "hydrology-model-present"
  | "projection-plan-present"
  | "terrain-readback-present"
  | "metadata-readback-present"
  | "lake-readback-present"
  | "floodplain-apply-present"
  | "rendered-evidence-missing"
  | "acceptance-evidence-missing"
  | "no-physical-rivers"
  | "minor-only-expected-no-navigable"
  | "major-present-none-selected"
  | "selected-rejected-by-engine"
  | "terrain-match"
  | "terrain-match-metadata-divergent"
  | "terrain-mismatch"
  | "metadata-readback-missing"
  | "native-writer-parity-unproven"
  | "floodplain-intent-missing"
  | "floodplain-apply-rejected"
  | "floodplain-live-missing"
  | "lake-exact-log-missing";

export type RiverLakeInspectorLayerRef = Readonly<{
  dataTypeKey: string;
  layerKey: string;
  /** One-based position among layers of a repeated type, in step and layer-key order. */
  layerNumber?: number;
  stageId: string;
  stepId: string;
  stepIndex: number;
  spaceId: VizSpaceId;
  kind: VizLayerKind;
  role: string | null;
  variantKey: string | null;
  visibility: VizLayerVisibility;
  label: string;
  renderModeId: string;
  nonZeroCount: number | null;
  sampleCount: number | null;
  presentation: RiverLakeInspectorMaskPresentation;
}>;

type RiverLakeInspectorRow = Readonly<{
  rowKey: string;
  lane: RiverLakeInspectorLane;
  laneLabel: string;
  label: string;
  evidenceClass: RiverLakeInspectorEvidenceClass;
  claimStatus: RiverLakeInspectorClaimStatus;
  displayStatus: RiverLakeInspectorDisplayStatus;
  counts: Readonly<Record<string, number>>;
  layerRefs: readonly RiverLakeInspectorLayerRef[];
  evidence: readonly string[];
}>;

export type RiverLakeFloodplainInspectorSummary = Readonly<{
  version: 1;
  rows: readonly RiverLakeInspectorRow[];
}>;

type LaneSpec = Readonly<{
  rowKey: string;
  lane: RiverLakeInspectorLane;
  laneLabel: string;
  label: string;
  evidenceClass: RiverLakeInspectorEvidenceClass;
  dataTypeKeys: readonly string[];
  requiredDataTypeKeys: readonly string[];
  presentStatus: RiverLakeInspectorDisplayStatus;
  presentClaimStatus?: RiverLakeInspectorClaimStatus;
  missingStatus: RiverLakeInspectorDisplayStatus;
  missingClaimStatus?: RiverLakeInspectorClaimStatus;
  missingEvidence: string;
  presentEvidence: string;
}>;

const LANE_SPECS: readonly LaneSpec[] = [
  {
    rowKey: "hydrology-model",
    lane: "hydrology",
    laneLabel: "Hydrology",
    label: "Drainage model",
    evidenceClass: "hydrology-model",
    dataTypeKeys: [
      "hydrology.hydrography.discharge",
      "hydrology.hydrography.riverClass",
      "hydrology.hydrography.upstreamArea",
      "hydrology.hydrography.streamOrderProxy",
      "hydrology.hydrography.flowPermanenceProxy",
      "hydrology.hydrography.mouthType",
      "hydrology.lakes.lakePlan",
    ],
    requiredDataTypeKeys: ["hydrology.hydrography.riverClass"],
    presentStatus: "hydrology-model-present",
    missingStatus: "no-physical-rivers",
    missingEvidence:
      "No Hydrology river-class layer is present in this run manifest; Studio cannot inspect the physical river model for this run.",
    presentEvidence:
      "Same-run Hydrology layers are present. Non-zero river counts require the Hydrology summary artifact, not manifest inference.",
  },
  {
    rowKey: "projection-plan",
    lane: "projection",
    laneLabel: "Projection",
    label: "Navigable river plan",
    evidenceClass: "projection-plan",
    dataTypeKeys: [
      "map.rivers.projectedRiverMask",
      "map.rivers.plannedMinorRiverMask",
      "map.rivers.plannedMajorRiverMask",
      "map.rivers.riverClass",
    ],
    requiredDataTypeKeys: ["map.rivers.projectedRiverMask"],
    presentStatus: "projection-plan-present",
    missingStatus: "major-present-none-selected",
    missingEvidence:
      "No projected navigable-river mask is present; this run has no Studio-visible projection plan layer.",
    presentEvidence:
      "The projected navigable-river mask is present and labeled as projection-plan evidence, not engine terrain readback.",
  },
  {
    rowKey: "terrain-readback",
    lane: "terrain-readback",
    laneLabel: "Terrain",
    label: "Preview river terrain",
    evidenceClass: "terrain-readback",
    dataTypeKeys: ["map.rivers.engineRiverMask", "map.rivers.riverMismatchMask"],
    requiredDataTypeKeys: ["map.rivers.engineRiverMask"],
    presentStatus: "terrain-readback-present",
    missingStatus: "selected-rejected-by-engine",
    missingEvidence:
      "No engine terrain readback layer is present; terrain parity cannot be checked from this manifest.",
    presentEvidence:
      "The engine terrain readback layer is present. Exact parity still depends on same-run mismatch counters.",
  },
  {
    rowKey: "metadata-readback",
    lane: "metadata-readback",
    laneLabel: "Metadata",
    label: "Preview river metadata",
    evidenceClass: "metadata-readback",
    // The mismatch mask compares planned navigable tiles with terrain only.
    dataTypeKeys: [
      "map.rivers.engineNavigableRiverMetadataMask",
      "map.rivers.engineMinorRiverMask",
    ],
    requiredDataTypeKeys: ["map.rivers.engineNavigableRiverMetadataMask"],
    presentStatus: "metadata-readback-present",
    missingStatus: "metadata-readback-missing",
    missingEvidence:
      "No Civ river metadata readback layer is present; metadata parity is unresolved for this run.",
    presentEvidence: "Civ river metadata readback layers are present behind debug inspection.",
  },
  {
    rowKey: "lake-plan-readback",
    lane: "lakes",
    laneLabel: "Lakes",
    label: "Lake tiles",
    evidenceClass: "lake-final",
    dataTypeKeys: [
      "hydrology.lakes.lakePlan",
      "map.hydrology.lakes.plannedLakeMask",
      "map.hydrology.lakes.engineLakeMask",
      "map.hydrology.lakes.rejectedLakeMask",
    ],
    requiredDataTypeKeys: [
      "map.hydrology.lakes.plannedLakeMask",
      "map.hydrology.lakes.engineLakeMask",
    ],
    presentStatus: "lake-readback-present",
    missingStatus: "lake-exact-log-missing",
    missingEvidence:
      "Lake plan/readback layers are incomplete; exact lake acceptance requires planned and engine lake evidence.",
    presentEvidence:
      "Lake plan and engine readback layers are present. Exact drift counts come from lake parity counters.",
  },
  {
    rowKey: "lake-exact-counters",
    lane: "lakes",
    laneLabel: "Lakes",
    label: "Lake exact counters",
    evidenceClass: "lake-final",
    dataTypeKeys: [],
    requiredDataTypeKeys: [],
    presentStatus: "lake-exact-log-missing",
    missingStatus: "lake-exact-log-missing",
    missingClaimStatus: "unresolved",
    missingEvidence:
      "Exact lake closure requires accepted-lake count plus final water/classification drift counters from same-run parity, not manifest layers.",
    presentEvidence:
      "Exact lake closure requires accepted-lake count plus final water/classification drift counters from same-run parity, not manifest layers.",
  },
  {
    rowKey: "floodplain-intent",
    lane: "floodplains",
    laneLabel: "Floodplains",
    label: "Floodplain intent",
    evidenceClass: "floodplain-active",
    dataTypeKeys: [
      "map.ecology.features.floodplainIntentMask",
      "ecology.features.floodplainIntentMask",
    ],
    requiredDataTypeKeys: ["map.ecology.features.floodplainIntentMask"],
    presentStatus: "floodplain-apply-present",
    missingStatus: "floodplain-intent-missing",
    missingEvidence:
      "No floodplain intent layer is present; Studio cannot inspect whether the pipeline planned floodplain-family features.",
    presentEvidence:
      "Floodplain intent is present as a planning layer. Product verification still needs apply and live readback evidence.",
  },
  {
    rowKey: "floodplain-apply",
    lane: "floodplains",
    laneLabel: "Floodplains",
    label: "Floodplain apply",
    evidenceClass: "floodplain-active",
    dataTypeKeys: [
      "map.ecology.features.floodplainAppliedMask",
      "map.ecology.features.floodplainRejectedMask",
      "map.ecology.features.rejectionMask",
    ],
    requiredDataTypeKeys: ["map.ecology.features.floodplainAppliedMask"],
    presentStatus: "floodplain-apply-present",
    missingStatus: "floodplain-live-missing",
    missingEvidence:
      "No floodplain applied mask is present; floodplain application cannot be inspected from this manifest.",
    presentEvidence:
      "Floodplain applied/rejected masks are present. Live floodplain-family readback remains a separate evidence row.",
  },
  {
    rowKey: "floodplain-live-readback",
    lane: "floodplains",
    laneLabel: "Floodplains",
    label: "Floodplain live readback",
    evidenceClass: "floodplain-active",
    dataTypeKeys: [],
    requiredDataTypeKeys: [],
    presentStatus: "floodplain-live-missing",
    missingStatus: "floodplain-live-missing",
    missingClaimStatus: "unresolved",
    missingEvidence:
      "Live floodplain verification requires nonzero floodplain-family feature readback from the same Civ run; Studio manifest layers cannot close it.",
    presentEvidence:
      "Live floodplain verification requires nonzero floodplain-family feature readback from the same Civ run; Studio manifest layers cannot close it.",
  },
  {
    rowKey: "civ-rendered",
    lane: "rendered",
    laneLabel: "Rendered",
    label: "In-game visible rivers",
    evidenceClass: "civ-rendered",
    dataTypeKeys: [],
    requiredDataTypeKeys: [],
    presentStatus: "rendered-evidence-missing",
    missingStatus: "rendered-evidence-missing",
    missingClaimStatus: "unresolved",
    missingEvidence:
      "Studio manifest layers cannot prove rendered Civ visibility; this row closes only with same-run game screenshots.",
    presentEvidence:
      "Studio manifest layers cannot prove rendered Civ visibility; this row closes only with same-run game screenshots.",
  },
  {
    rowKey: "product-acceptance",
    lane: "acceptance",
    laneLabel: "Acceptance",
    label: "Product closure",
    evidenceClass: "product-acceptance",
    dataTypeKeys: [],
    requiredDataTypeKeys: [],
    presentStatus: "acceptance-evidence-missing",
    missingStatus: "acceptance-evidence-missing",
    missingClaimStatus: "unresolved",
    missingEvidence:
      "Product acceptance requires Hydrology, projection, readback, Studio parity, and rendered Civ evidence from the same run.",
    presentEvidence:
      "Product acceptance requires Hydrology, projection, readback, Studio parity, and rendered Civ evidence from the same run.",
  },
];

const COUNT_LABEL_BY_DATA_TYPE_KEY: Readonly<Record<string, string>> = {
  "hydrology.hydrography.riverClass": "rivers",
  "hydrology.lakes.lakePlan": "lake intent",
  "map.rivers.projectedRiverMask": "projected",
  "map.rivers.plannedMinorRiverMask": "minor",
  "map.rivers.plannedMajorRiverMask": "major",
  "map.rivers.engineRiverMask": "terrain",
  "map.rivers.engineNavigableRiverMetadataMask": "metadata",
  "map.rivers.engineMinorRiverMask": "minor meta",
  "map.rivers.riverMismatchMask": "mismatch",
  "map.hydrology.lakes.plannedLakeMask": "planned lakes",
  "map.hydrology.lakes.engineLakeMask": "preview lakes",
  "map.hydrology.lakes.rejectedLakeMask": "rejected lakes",
  "ecology.features.floodplainIntentMask": "plan",
  "map.ecology.features.floodplainIntentMask": "apply input",
  "map.ecology.features.floodplainAppliedMask": "fp applied",
  "map.ecology.features.floodplainRejectedMask": "fp rejected",
  "map.ecology.featureType": "features",
  "map.ecology.features.rejectionMask": "all feature rejects",
};

// The Studio worker uses the preview adapter. Keep the producer's keys and
// roles for selection, but name the preview and the two intent stages here.
const INSPECTOR_LAYER_LABELS: Readonly<Record<string, string>> = {
  "map.rivers.engineRiverMask": "Preview navigable river terrain",
  "map.rivers.engineNavigableRiverMetadataMask": "Preview navigable river metadata",
  "map.rivers.engineMinorRiverMask": "Preview minor rivers",
  "map.hydrology.lakes.engineLakeMask": "Preview lake mask",
  "ecology.features.floodplainIntentMask": "Plan Floodplains",
  "map.ecology.features.floodplainIntentMask": "Features Apply input",
};

const MASK_PRESENTATIONS: Readonly<
  Record<RiverLakeInspectorMaskCategory, RiverLakeInspectorMaskPresentation>
> = {
  "physical-river-model": {
    category: "physical-river-model",
    categoryLabel: "Hydrology model",
    palette: {
      paletteId: "river-model-blue",
      label: "Hydrology model",
      activeColor: "#2563eb",
      inactiveColor: "#dbeafe",
      debugColor: "#1e40af",
    },
  },
  "navigable-projection": {
    category: "navigable-projection",
    categoryLabel: "Projection plan",
    palette: {
      paletteId: "river-projection-teal",
      label: "Projection plan",
      activeColor: "#0f766e",
      inactiveColor: "#ccfbf1",
      debugColor: "#134e4a",
    },
  },
  "engine-terrain-readback": {
    category: "engine-terrain-readback",
    categoryLabel: "Terrain readback",
    palette: {
      paletteId: "terrain-readback-cyan",
      label: "Terrain readback",
      activeColor: "#0891b2",
      inactiveColor: "#cffafe",
      debugColor: "#155e75",
    },
  },
  "engine-metadata-readback": {
    category: "engine-metadata-readback",
    categoryLabel: "Metadata readback",
    palette: {
      paletteId: "metadata-readback-violet",
      label: "Metadata readback",
      activeColor: "#7c3aed",
      inactiveColor: "#ede9fe",
      debugColor: "#5b21b6",
    },
  },
  "lake-plan-readback": {
    category: "lake-plan-readback",
    categoryLabel: "Lake plan/readback",
    palette: {
      paletteId: "lake-plan-indigo",
      label: "Lake plan/readback",
      activeColor: "#4f46e5",
      inactiveColor: "#e0e7ff",
      debugColor: "#3730a3",
    },
  },
  "floodplain-intent": {
    category: "floodplain-intent",
    categoryLabel: "Floodplain intent",
    palette: {
      paletteId: "floodplain-intent-lime",
      label: "Floodplain intent",
      activeColor: "#65a30d",
      inactiveColor: "#ecfccb",
      debugColor: "#3f6212",
    },
  },
  "floodplain-apply": {
    category: "floodplain-apply",
    categoryLabel: "Floodplain apply",
    palette: {
      paletteId: "floodplain-apply-green",
      label: "Floodplain apply",
      activeColor: "#16a34a",
      inactiveColor: "#dcfce7",
      debugColor: "#166534",
    },
  },
  "mismatch-debug": {
    category: "mismatch-debug",
    categoryLabel: "Mismatch/debug",
    palette: {
      paletteId: "mismatch-debug-red",
      label: "Mismatch/debug",
      activeColor: "#dc2626",
      inactiveColor: "#fee2e2",
      debugColor: "#991b1b",
    },
  },
  "evidence-only": {
    category: "evidence-only",
    categoryLabel: "Evidence-only",
    palette: {
      paletteId: "evidence-only-slate",
      label: "Evidence-only",
      activeColor: "#64748b",
      inactiveColor: "#e2e8f0",
      debugColor: "#334155",
    },
  },
};

function maskCategoryForLayer(layer: VizLayerEntryV2): RiverLakeInspectorMaskCategory {
  const key = layer.dataTypeKey;
  if (
    key.includes("MismatchMask") ||
    key.includes("RejectedMask") ||
    key.includes("rejectionMask")
  ) {
    return "mismatch-debug";
  }
  if (
    key === "map.rivers.engineNavigableRiverMetadataMask" ||
    key === "map.rivers.engineMinorRiverMask"
  ) {
    return "engine-metadata-readback";
  }
  if (key === "map.rivers.engineRiverMask") return "engine-terrain-readback";
  if (key.startsWith("map.rivers.")) return "navigable-projection";
  if (key.startsWith("hydrology.hydrography.")) return "physical-river-model";
  if (key.includes(".lakes.") || key === "hydrology.lakes.lakePlan") return "lake-plan-readback";
  if (key.includes("floodplainIntentMask")) return "floodplain-intent";
  if (key.includes("floodplainAppliedMask") || key === "map.ecology.featureType")
    return "floodplain-apply";
  return "evidence-only";
}

function maskPresentationForLayer(layer: VizLayerEntryV2): RiverLakeInspectorMaskPresentation {
  return MASK_PRESENTATIONS[maskCategoryForLayer(layer)];
}

function resolveLayerVisibility(layer: VizLayerEntryV2): VizLayerVisibility {
  const visibility = layer.meta?.visibility;
  if (visibility === "debug") return "debug";
  if (visibility === "hidden") return "hidden";
  return "default";
}

function renderModeIdFor(layer: VizLayerEntryV2): string {
  const role = layer.meta?.role;
  return role ? `${layer.kind}:${role}` : layer.kind;
}

function asNumberArray(
  buffer: ArrayBuffer,
  format: VizScalarFormat,
  width: number,
  height: number,
  label: string
): ArrayLike<number> {
  assertVizBinaryByteLength(
    buffer.byteLength,
    { kind: "grid-values", format, width, height },
    label
  );
  if (format === "u8") return new Uint8Array(buffer);
  if (format === "i8") return new Int8Array(buffer);
  if (format === "u16") return new Uint16Array(buffer);
  if (format === "i16") return new Int16Array(buffer);
  if (format === "i32") return new Int32Array(buffer);
  return new Float32Array(buffer);
}

function countNonZeroSamples(
  layer: VizLayerEntryV2
): { nonZeroCount: number; sampleCount: number } | null {
  if (layer.kind !== "grid") return null;
  if (layer.field.data.kind !== "inline") return null;
  const values = asNumberArray(
    layer.field.data.buffer,
    layer.field.format,
    layer.dims.width,
    layer.dims.height,
    `River/lake inspector layer "${layer.layerKey}" values`
  );

  let nonZeroCount = 0;
  let sampleCount = 0;
  for (let i = 0; i < values.length; i++) {
    const value = values[i] as number;
    if (!Number.isFinite(value)) continue;
    sampleCount += 1;
    if (value !== 0) nonZeroCount += 1;
  }

  return { nonZeroCount, sampleCount };
}

function toLayerRef(layer: VizLayerEntryV2): RiverLakeInspectorLayerRef {
  const samples = countNonZeroSamples(layer);
  return {
    dataTypeKey: layer.dataTypeKey,
    layerKey: layer.layerKey,
    stageId: layer.stageId,
    stepId: layer.stepId,
    stepIndex: layer.stepIndex,
    spaceId: layer.spaceId,
    kind: layer.kind,
    role: layer.meta?.role ?? null,
    variantKey: layer.variantKey ?? null,
    visibility: resolveLayerVisibility(layer),
    label: INSPECTOR_LAYER_LABELS[layer.dataTypeKey] ?? layer.meta?.label ?? layer.dataTypeKey,
    renderModeId: renderModeIdFor(layer),
    nonZeroCount: samples?.nonZeroCount ?? null,
    sampleCount: samples?.sampleCount ?? null,
    presentation: maskPresentationForLayer(layer),
  };
}

function collectRefs(
  layersByDataTypeKey: ReadonlyMap<string, readonly VizLayerEntryV2[]>,
  dataTypeKeys: readonly string[]
): RiverLakeInspectorLayerRef[] {
  const refs: RiverLakeInspectorLayerRef[] = [];
  for (const dataTypeKey of dataTypeKeys) {
    const layers = layersByDataTypeKey.get(dataTypeKey) ?? [];
    for (const [index, layer] of layers.entries()) {
      const ref = toLayerRef(layer);
      refs.push(layers.length > 1 ? { ...ref, layerNumber: index + 1 } : ref);
    }
  }
  return refs.sort((a, b) => {
    if (a.stepIndex !== b.stepIndex) return a.stepIndex - b.stepIndex;
    return a.layerKey.localeCompare(b.layerKey);
  });
}

function hasRequiredRefs(
  layersByDataTypeKey: ReadonlyMap<string, readonly VizLayerEntryV2[]>,
  requiredDataTypeKeys: readonly string[]
): boolean {
  if (requiredDataTypeKeys.length === 0) return false;
  return requiredDataTypeKeys.every(
    (dataTypeKey) => (layersByDataTypeKey.get(dataTypeKey)?.length ?? 0) > 0
  );
}

function countByVisibility(refs: readonly RiverLakeInspectorLayerRef[]): Record<string, number> {
  const counts: Record<string, number> = {};
  if (refs.length > 0) counts.layers = refs.length;
  const defaultCount = refs.filter((ref) => ref.visibility === "default").length;
  const debugCount = refs.filter((ref) => ref.visibility === "debug").length;
  if (defaultCount > 0) counts.default = defaultCount;
  if (debugCount > 0) counts.debug = debugCount;
  for (const ref of refs) {
    const label = COUNT_LABEL_BY_DATA_TYPE_KEY[ref.dataTypeKey];
    if (!label || ref.nonZeroCount == null) continue;
    // Each mask has its own count, even when steps cover identical tiles.
    const key = ref.layerNumber ? `#${ref.layerNumber} ${label}` : label;
    counts[key] = ref.nonZeroCount;
  }
  return counts;
}

/** Summarizes ordered layer evidence without claiming lanes whose required artifacts are absent. */
export function buildRiverLakeFloodplainInspectorSummary(
  manifest: Pick<VizManifestV2, "layers"> | null
): RiverLakeFloodplainInspectorSummary | null {
  if (!manifest) return null;

  const mutableByDataTypeKey = new Map<string, VizLayerEntryV2[]>();
  for (const layer of manifest.layers) {
    const current = mutableByDataTypeKey.get(layer.dataTypeKey);
    if (current) current.push(layer);
    else mutableByDataTypeKey.set(layer.dataTypeKey, [layer]);
  }

  const layersByDataTypeKey = new Map<string, readonly VizLayerEntryV2[]>();
  for (const [dataTypeKey, layers] of mutableByDataTypeKey) {
    layersByDataTypeKey.set(
      dataTypeKey,
      [...layers].sort((a, b) => {
        if (a.stepIndex !== b.stepIndex) return a.stepIndex - b.stepIndex;
        return a.layerKey.localeCompare(b.layerKey);
      })
    );
  }

  return {
    version: 1,
    rows: LANE_SPECS.map((spec) => {
      const layerRefs = collectRefs(layersByDataTypeKey, spec.dataTypeKeys);
      const hasEvidence = hasRequiredRefs(layersByDataTypeKey, spec.requiredDataTypeKeys);
      const claimStatus: RiverLakeInspectorClaimStatus = hasEvidence
        ? (spec.presentClaimStatus ?? "available")
        : (spec.missingClaimStatus ?? "unresolved");
      return {
        rowKey: spec.rowKey,
        lane: spec.lane,
        laneLabel: spec.laneLabel,
        label: spec.label,
        evidenceClass: spec.evidenceClass,
        claimStatus,
        displayStatus: hasEvidence ? spec.presentStatus : spec.missingStatus,
        counts: countByVisibility(layerRefs),
        layerRefs,
        evidence: [hasEvidence ? spec.presentEvidence : spec.missingEvidence],
      };
    }),
  };
}

/** A declared study may lack evidence. Other maps have no water checklist at all. */
export function declaredWaterInspection(
  manifest: Pick<VizManifestV2, "layers"> | null,
  studies: readonly string[] | undefined
): RiverLakeFloodplainInspectorSummary | null {
  return studies?.includes("river-lake-floodplain")
    ? buildRiverLakeFloodplainInspectorSummary(manifest)
    : null;
}
