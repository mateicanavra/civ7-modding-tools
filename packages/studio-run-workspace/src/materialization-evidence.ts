import { type Static, Type } from "typebox";

/** Identifies a generated or installed script for comparison. */
export const fileIdentity = Type.Object(
  {
    path: Type.String(),
    sha256: Type.String(),
    sizeBytes: Type.Number(),
    mtimeMs: Type.Number(),
    mtimeIso: Type.String(),
  },
  { additionalProperties: false }
);
export type RunInGameFileIdentity = Static<typeof fileIdentity>;

const contentMarkerEvidence = Type.Object(
  {
    id: Type.String(),
    marker: Type.String(),
    present: Type.Boolean(),
  },
  { additionalProperties: false }
);
export type RunInGameContentMarkerEvidence = Static<typeof contentMarkerEvidence>;

/** Records the content markers observed at one script path. */
export const fileContentEvidence = Type.Object(
  {
    path: Type.String(),
    markers: Type.Array(contentMarkerEvidence),
  },
  { additionalProperties: false }
);
export type RunInGameFileContentEvidence = Static<typeof fileContentEvidence>;

/**
 * Private diagnostics/evidence for how a Run in Game request became a
 * concrete map script. This schema intentionally admits absolute generated-mod
 * paths, so it must stay behind diagnostics lookup. For draft Play the
 * generated digest identifies just the script bytes. It says nothing about
 * the installed Controller UI or the rest of its registration.
 */
export const materializationStatus = Type.Object(
  {
    path: Type.Optional(Type.String()),
    mapScript: Type.Optional(Type.String()),
    canonicalConfigDigest: Type.Optional(Type.String()),
    launchEnvelopeDigest: Type.Optional(Type.String()),
    generationManifestDigest: Type.Optional(Type.String()),
    runArtifactId: Type.Optional(Type.String()),
    generatedModRoot: Type.Optional(Type.String()),
    generatedModFileCount: Type.Optional(Type.Number()),
    generatedModDigest: Type.Optional(Type.String()),
    mapRowId: Type.Optional(Type.String()),
    localModScript: Type.Optional(fileIdentity),
    deployedModScript: Type.Optional(fileIdentity),
    localModScriptContent: Type.Optional(fileContentEvidence),
    deployedModScriptContent: Type.Optional(fileContentEvidence),
  },
  { additionalProperties: false }
);
export type RunInGameMaterializationStatus = Static<typeof materializationStatus>;
