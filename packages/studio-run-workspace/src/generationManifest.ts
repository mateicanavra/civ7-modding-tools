import { freezeSnapshot, isPortableJsonValue } from "@swooper/mapgen-config";
import { type Static, Type } from "typebox";
import { Value } from "typebox/value";
import { type RunCorrelation, runCorrelationForManifest } from "./correlation.js";
import { sha256Hex } from "./digest.js";
import type { LaunchEnvelope, LaunchEnvelopeDigest } from "./launch-envelope.js";
import { launchEnvelope, snapshotLaunchEnvelope } from "./launch-envelope.js";
import {
  createRunArtifactId,
  logicalRunRequestRoot,
  RUN_GENERATED_MOD_DIRECTORY,
  RUN_GENERATION_MANIFEST_FILE,
  type RunArtifactId,
  SAFE_RUN_ARTIFACT_ID,
  SAFE_RUN_REQUEST_ID,
} from "./paths.js";

const SHA256_HEX = /^[a-f0-9]{64}$/;

/** Hashed generation evidence tying a request to its launch input and artifact identity. */
export const studioRunGenerationManifestPayloadSchema = Type.Object(
  {
    schemaVersion: Type.Literal(3),
    requestId: Type.String({ pattern: SAFE_RUN_REQUEST_ID.source }),
    runArtifactId: Type.String({ pattern: SAFE_RUN_ARTIFACT_ID.source }),
    workspace: Type.Object(
      {
        requestRoot: Type.String(),
        generationManifestPath: Type.Literal(RUN_GENERATION_MANIFEST_FILE),
        generatedModRoot: Type.Literal(RUN_GENERATED_MOD_DIRECTORY),
      },
      { additionalProperties: false }
    ),
    launchEnvelope,
    canonicalConfigDigest: Type.String({ pattern: SHA256_HEX.source }),
    launchEnvelopeDigest: Type.String({ pattern: SHA256_HEX.source }),
  },
  { additionalProperties: false }
);

/** Persisted generation evidence with a digest covering the complete payload. */
export const studioRunGenerationManifestSchema = Type.Object(
  {
    payload: studioRunGenerationManifestPayloadSchema,
    generationManifestDigest: Type.String({ pattern: SHA256_HEX.source }),
  },
  { additionalProperties: false }
);

export type StudioRunGenerationManifestInput = Readonly<{
  requestId: string;
  launchEnvelope: LaunchEnvelope;
}>;

export type StudioRunGenerationManifestPayload = Readonly<{
  schemaVersion: 3;
  requestId: string;
  readonly runArtifactId: RunArtifactId;
  readonly workspace: Readonly<{
    requestRoot: string;
    generationManifestPath: typeof RUN_GENERATION_MANIFEST_FILE;
    generatedModRoot: typeof RUN_GENERATED_MOD_DIRECTORY;
  }>;
  readonly launchEnvelope: LaunchEnvelope;
  readonly canonicalConfigDigest: string;
  readonly launchEnvelopeDigest: LaunchEnvelopeDigest;
}>;

export type StudioRunGenerationManifest = Readonly<{
  readonly payload: StudioRunGenerationManifestPayload;
  readonly generationManifestDigest: string;
}>;

export type StudioRunGenerationManifestReference = Readonly<{
  path: string;
  generationManifestDigest: string;
  runArtifactId: RunArtifactId;
  correlation: RunCorrelation;
}>;

/**
 * Builds the unsigned generation payload whose canonical JSON is hashed.
 *
 * The persisted manifest wraps this payload with `/generationManifestDigest`;
 * that digest field is intentionally outside the hash input.
 */
export function buildStudioRunGenerationManifestPayload(
  input: StudioRunGenerationManifestInput
): StudioRunGenerationManifestPayload {
  const snapshot = snapshotManifestLaunchEnvelope(input.launchEnvelope);
  const launchEnvelopeDigest = canonicalValueDigest(snapshot);
  return freezeSnapshot({
    schemaVersion: 3,
    requestId: input.requestId,
    runArtifactId: createRunArtifactId(input.requestId),
    workspace: {
      requestRoot: logicalRunRequestRoot(input.requestId),
      generationManifestPath: RUN_GENERATION_MANIFEST_FILE,
      generatedModRoot: RUN_GENERATED_MOD_DIRECTORY,
    },
    launchEnvelope: snapshot,
    canonicalConfigDigest: canonicalValueDigest(snapshot.canonicalConfig),
    launchEnvelopeDigest,
  });
}

/** Wraps an admitted payload with the digest used for later integrity checks. */
export function buildStudioRunGenerationManifest(
  payload: StudioRunGenerationManifestPayload
): StudioRunGenerationManifest {
  return freezeSnapshot({
    payload,
    generationManifestDigest: generationManifestDigest(payload),
  });
}

/** Computes the payload digest without including the manifest's own digest field. */
export function generationManifestDigest(payload: StudioRunGenerationManifestPayload): string {
  return canonicalValueDigest(payload);
}

/** SHA-256 of the canonical sorted-JSON representation used by Run in Game evidence. */
export function canonicalValueDigest(value: unknown): string {
  return sha256Hex(canonicalSortedJson(value));
}

/** Serializes values with recursively sorted keys for stable evidence hashing. */
export function canonicalSortedJson(value: unknown): string {
  return JSON.stringify(canonicalize(value)) ?? "undefined";
}

/** Admits persisted evidence only after validating its topology and every derived digest. */
export function parseStudioRunGenerationManifest(value: unknown): StudioRunGenerationManifest {
  if (!isPortableJsonValue(value) || !Value.Check(studioRunGenerationManifestSchema, value)) {
    throw new Error("Invalid StudioRunGenerationManifest.");
  }
  const parsed = Value.Parse(studioRunGenerationManifestSchema, value);
  if (parsed.payload.runArtifactId !== createRunArtifactId(parsed.payload.requestId)) {
    throw new Error("StudioRunGenerationManifest runArtifactId does not match requestId.");
  }
  if (parsed.payload.workspace.requestRoot !== logicalRunRequestRoot(parsed.payload.requestId)) {
    throw new Error("StudioRunGenerationManifest requestRoot does not match requestId.");
  }
  const snapshot = snapshotManifestLaunchEnvelope(parsed.payload.launchEnvelope);
  if (parsed.payload.canonicalConfigDigest !== canonicalValueDigest(snapshot.canonicalConfig)) {
    throw new Error(
      "StudioRunGenerationManifest canonicalConfigDigest does not match canonical config."
    );
  }
  if (parsed.payload.launchEnvelopeDigest !== canonicalValueDigest(snapshot)) {
    throw new Error(
      "StudioRunGenerationManifest launchEnvelopeDigest does not match launch envelope."
    );
  }
  const manifest = buildStudioRunGenerationManifest(
    buildStudioRunGenerationManifestPayload({
      requestId: parsed.payload.requestId,
      launchEnvelope: snapshot,
    })
  );
  if (parsed.generationManifestDigest !== manifest.generationManifestDigest) {
    throw new Error("StudioRunGenerationManifest digest does not match payload.");
  }
  return manifest;
}

/** Identifies the admitted input of a bundled map without parsing its JavaScript. */
export function studioRunMapScriptHeader(generationManifestDigest: string): string {
  if (!SHA256_HEX.test(generationManifestDigest)) {
    throw new Error("Expected a Studio run manifest digest.");
  }
  return `// Civ7 run manifest: ${generationManifestDigest}\n`;
}

/** Verifies that evidence also belongs to the request directory supplied by the reader. */
export function parseStudioRunManifestFile(
  text: string,
  requestId: string
): StudioRunGenerationManifest {
  const manifest = parseStudioRunGenerationManifest(JSON.parse(text));
  if (requestId !== manifest.payload.requestId) {
    throw new Error("The generation manifest belongs to a different request workspace.");
  }
  return manifest;
}

/** Capture the immutable manifest and its persisted bytes before the first filesystem await. */
export function prepareStudioRunManifestFile(input: StudioRunGenerationManifestInput) {
  const manifest = buildStudioRunGenerationManifest(buildStudioRunGenerationManifestPayload(input));
  return {
    text: `${JSON.stringify(manifest, null, 2)}\n`,
    reference: {
      runArtifactId: manifest.payload.runArtifactId,
      generationManifestDigest: manifest.generationManifestDigest,
      correlation: runCorrelationForManifest(manifest),
    },
  };
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const item = Object.getOwnPropertyDescriptor(value, key)?.value;
      if (item !== undefined) out[key] = canonicalize(item);
    }
    return out;
  }
  return value;
}

function snapshotManifestLaunchEnvelope(value: unknown): LaunchEnvelope {
  if (!isPortableJsonValue(value) || !Value.Check(launchEnvelope, value)) {
    throw new Error("StudioRunGenerationManifest launchEnvelope must be portable and complete.");
  }
  const parsed = Value.Parse(launchEnvelope, value);
  return snapshotLaunchEnvelope({
    seed: parsed.seed,
    gameSeed: parsed.gameSeed,
    worldSettings: {
      mapSize: parsed.worldSettings.mapSize,
      ...(parsed.worldSettings.playerCount === undefined
        ? {}
        : { playerCount: parsed.worldSettings.playerCount }),
      ...(parsed.worldSettings.resources === undefined
        ? {}
        : { resources: parsed.worldSettings.resources }),
    },
    setupConfig: parsed.setupConfig,
    canonicalConfig: parsed.canonicalConfig,
  });
}
