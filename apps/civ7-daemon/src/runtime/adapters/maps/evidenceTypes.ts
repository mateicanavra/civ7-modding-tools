import type { RunInGameExactAuthorshipEvidence as PublicRunInGameExactAuthorshipEvidence } from "@civ7/studio-run-workspace/authorship-evidence";

type RunInGameDetailedResourcePlacementRejectionRow = Readonly<{
  status: "rejected" | "mismatch";
  resourceType: number;
  resource?: string;
  plotIndex: number;
  x: number;
  y: number;
  reason?: string;
  observedResourceType?: number;
  observedResource?: string;
  assignmentPhase?: string;
  assignmentOrder?: number;
  initialResourceType?: number;
  preferredResourceType?: number | null;
  perTypeCountBefore?: number;
  legalPlotCountForResource?: number;
  targetMinPerType?: number;
}>;

type RunInGameDetailedNaturalWonderPlacementCoordinateRow = Readonly<{
  status: "placed" | "rejected";
  featureType: number;
  plotIndex: number;
  x: number;
  y: number;
  direction: number;
  elevation?: number;
  reason: string;
  observedFeatureType?: number;
  observedPlotIndex?: number;
  expectedFootprintReadback?: ReadonlyArray<
    Readonly<{
      plotIndex: number;
      observedFeatureType: number;
    }>
  >;
  expectedFootprintReadbackStatus?: "empty-expected-footprint" | "partial-expected-footprint";
}>;

type RunInGameDetailedNaturalWonderPlanRow = Readonly<{
  plotIndex: number;
  x: number;
  y: number;
  featureType: number;
  direction: number;
  elevation?: number;
  priorityPpm?: number;
}>;

/**
 * Studio's parsed run evidence, preserving raw product payloads while projecting
 * only the bounded summaries the Run in Game workflow directly consumes.
 */
type RunInGameDetailedEvidenceLog = Readonly<{
  logPath?: string;
  observedAt?: string;
  requestId: string;
  canonicalConfigDigest: string;
  launchEnvelopeDigest: string;
  seed: number;
  mapSize?: string;
  dimensions: Readonly<{ width: number; height: number }>;
  evidencePayload: unknown;
  completionPayload: unknown;
  featureApply?: Readonly<{
    marker: "FEATURE_APPLY_V1";
    payload: unknown;
    stats?: Readonly<{
      attempted: number;
      applied: number;
      rejected: number;
      rejectedCanHaveFeature: number;
      attemptedByFeature?: Readonly<Record<string, number>>;
      appliedByFeature?: Readonly<Record<string, number>>;
      rejectedCanHaveFeatureByFeature?: Readonly<Record<string, number>>;
    }>;
  }>;
  placementParity?: Readonly<{
    marker: "PLACEMENT_PARITY_V1";
    payload: unknown;
    version: 1;
    waterDriftCount: number;
    acceptedLakeTileCount: number;
    finalLakeWaterDriftCount: number;
    finalLakeClassificationDriftCount: number;
  }>;
  resourcePlacement?: Readonly<{
    marker: "RESOURCE_PLACEMENT_V1";
    payload: unknown;
    stats?: Readonly<{
      version: number;
      plannedCount: number;
      placedCount: number;
      rejectedCount: number;
      mismatchCount: number;
      rejectionExampleCount?: number;
      rejectionExamples?: ReadonlyArray<string>;
      rejectionRows?: ReadonlyArray<RunInGameDetailedResourcePlacementRejectionRow>;
    }>;
    coordinateEvidence?: Readonly<{
      version: number;
      placed: Readonly<{ count: number; hash32: string }>;
      rejected?: Readonly<{ count: number; hash32: string }>;
      mismatch?: Readonly<{ count: number; hash32: string }>;
    }>;
  }>;
  naturalWonderPlan?: Readonly<{
    marker: "NATURAL_WONDER_PLAN_V1";
    payload: unknown;
    stats?: Readonly<{
      version: number;
      wondersCount: number;
      targetCount: number;
      plannedCount: number;
    }>;
    coordinateEvidence?: Readonly<{
      version: number;
      planned: Readonly<{ count: number; hash32: string }>;
    }>;
    planRows?: ReadonlyArray<RunInGameDetailedNaturalWonderPlanRow>;
  }>;
  naturalWonderPlanInput?: Readonly<{
    marker: "NATURAL_WONDER_PLAN_INPUT_V4";
    payload: unknown;
  }>;
  naturalWonderPlacement?: Readonly<{
    marker: "NATURAL_WONDER_PLACEMENT_V1";
    payload: unknown;
    stats?: Readonly<{
      version: number;
      plannedCount: number;
      targetCount: number;
      placedCount: number;
      terrainAdjustedCount: number;
      skippedOutOfBoundsCount: number;
      rejectedCount: number;
      shortfallCount: number;
      rejectionExampleCount?: number;
      rejectionExamples?: ReadonlyArray<string>;
    }>;
    coordinateEvidence?: Readonly<{
      version: number;
      placed: Readonly<{ count: number; hash32: string }>;
      rejected?: Readonly<{ count: number; hash32: string }>;
    }>;
    coordinateRows?: ReadonlyArray<RunInGameDetailedNaturalWonderPlacementCoordinateRow>;
  }>;
  matched: string[];
}>;

/**
 * Refines the public exact-authorship result with Studio's detailed log evidence
 * while preserving the public complete-versus-unresolved state contract.
 */
export type RunInGameDetailedExactAuthorshipEvidence =
  PublicRunInGameExactAuthorshipEvidence extends infer Evidence
    ? Evidence extends Readonly<{ status: "complete" }>
      ? Omit<Evidence, "log"> & Readonly<{ log: RunInGameDetailedEvidenceLog }>
      : Evidence extends Readonly<{ status: "unresolved" }>
        ? Omit<Evidence, "log"> & Readonly<{ log?: RunInGameDetailedEvidenceLog }>
        : never
    : never;
