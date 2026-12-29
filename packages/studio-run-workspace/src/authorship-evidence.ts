import { Civ7SignedIntSeedSchema } from "@civ7/map-policy/setup";
import { type DeepReadonly, freezeSnapshot, isPortableJsonValue } from "@swooper/mapgen-config";
import { type Static, Type } from "typebox";
import { Value } from "typebox/value";
import {
  fileContentEvidence,
  fileIdentity,
  materializationStatus,
} from "./materialization-evidence.js";

const exactAuthorshipRequestEvidence = Type.Object(
  {
    recipeId: Type.String(),
    seed: Civ7SignedIntSeedSchema,
    gameSeed: Civ7SignedIntSeedSchema,
    mapSize: Type.String(),
    playerCount: Type.Optional(Type.Number()),
    resources: Type.Optional(Type.String()),
    setupConfigSource: Type.Optional(Type.String()),
  },
  { additionalProperties: false }
);

const partialExactAuthorshipRequestEvidence = Type.Partial(exactAuthorshipRequestEvidence);

const exactAuthorshipCivSetupEvidence = Type.Object(
  {
    mapScript: Type.String(),
    mapSize: Type.Unknown(),
    mapSeed: Civ7SignedIntSeedSchema,
    gameSeed: Civ7SignedIntSeedSchema,
    playerCount: Type.Optional(Type.Unknown()),
    rowCount: Type.Number(),
  },
  { additionalProperties: Type.Unknown() }
);

const partialExactAuthorshipCivSetupEvidence = Type.Partial(exactAuthorshipCivSetupEvidence);

const exactAuthorshipRuntimeEvidence = Type.Object(
  {
    seed: Type.Number(),
    width: Type.Number(),
    height: Type.Number(),
    plotCount: Type.Number(),
    turn: Type.Number(),
    gameHash: Type.Number(),
    sourceSnapshotId: Type.String(),
    snapshotHash: Type.String(),
  },
  { additionalProperties: Type.Unknown() }
);

const partialExactAuthorshipRuntimeEvidence = Type.Partial(exactAuthorshipRuntimeEvidence);

const exactAuthorshipLogEvidence = Type.Object(
  {
    logPath: Type.Optional(Type.String()),
    observedAt: Type.Optional(Type.String()),
    requestId: Type.String(),
    canonicalConfigDigest: Type.String(),
    launchEnvelopeDigest: Type.String(),
    seed: Type.Number(),
    mapSize: Type.Optional(Type.String()),
    dimensions: Type.Object(
      {
        width: Type.Number(),
        height: Type.Number(),
      },
      { additionalProperties: false }
    ),
    evidencePayload: Type.Unknown(),
    completionPayload: Type.Unknown(),
    matched: Type.Array(Type.String()),
  },
  { additionalProperties: Type.Unknown() }
);

const completeExactAuthorshipMaterializationEvidence = Type.Object(
  {
    ...materializationStatus.properties,
    mapScript: Type.String(),
    canonicalConfigDigest: Type.String(),
    launchEnvelopeDigest: Type.String(),
    generationManifestDigest: Type.String(),
    runArtifactId: Type.String(),
    generatedModRoot: Type.String(),
    generatedModFileCount: Type.Number(),
    generatedModDigest: Type.String(),
    mapRowId: Type.String(),
    localModScript: fileIdentity,
    deployedModScript: fileIdentity,
    localModScriptContent: fileContentEvidence,
    deployedModScriptContent: fileContentEvidence,
  },
  { additionalProperties: false }
);

/**
 * Exact authorship is a closed state space. Complete evidence has every
 * manifest-backed launch, materialization, setup, runtime, and log fact and no
 * unresolved links. Unresolved evidence retains partial evidence and at least one
 * explicit missing or mismatched link.
 */
export const exactAuthorshipEvidence = Type.Union([
  Type.Object(
    {
      status: Type.Literal("complete"),
      requestId: Type.String(),
      createdAt: Type.String(),
      canonicalConfigDigest: Type.String(),
      launchEnvelopeDigest: Type.String(),
      request: exactAuthorshipRequestEvidence,
      materialization: completeExactAuthorshipMaterializationEvidence,
      civSetup: exactAuthorshipCivSetupEvidence,
      runtime: exactAuthorshipRuntimeEvidence,
      log: exactAuthorshipLogEvidence,
      unresolvedLinks: Type.Tuple([]),
    },
    { additionalProperties: false }
  ),
  Type.Object(
    {
      status: Type.Literal("unresolved"),
      requestId: Type.String(),
      createdAt: Type.String(),
      canonicalConfigDigest: Type.Optional(Type.String()),
      launchEnvelopeDigest: Type.Optional(Type.String()),
      request: partialExactAuthorshipRequestEvidence,
      materialization: materializationStatus,
      civSetup: partialExactAuthorshipCivSetupEvidence,
      runtime: partialExactAuthorshipRuntimeEvidence,
      log: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
      unresolvedLinks: Type.Array(Type.String(), { minItems: 1 }),
    },
    { additionalProperties: false }
  ),
]);
export type RunInGameExactAuthorshipEvidence = DeepReadonly<Static<typeof exactAuthorshipEvidence>>;

/** Parses and freezes the single exact-authorship shape shared by builders and readers. */
export function snapshotRunInGameExactAuthorshipEvidence(
  value: unknown
): DeepReadonly<RunInGameExactAuthorshipEvidence> | undefined {
  if (!isPortableJsonValue(value) || !Value.Check(exactAuthorshipEvidence, value)) return undefined;
  return freezeSnapshot(Value.Parse(exactAuthorshipEvidence, Value.Clone(value)));
}
