import { sha256Hex } from "./digest.js";

/** Storage-key grammar preventing request identities from becoming path traversal input. */
export const SAFE_RUN_REQUEST_ID = /^[A-Za-z0-9._-]{1,191}$/;
/** Derived artifact identity grammar used by manifests and generated mod evidence. */
export const SAFE_RUN_ARTIFACT_ID = /^run-[a-f0-9]{20}$/;
/** Fixed manifest location relative to each request workspace. */
export const RUN_GENERATION_MANIFEST_FILE = "generation-manifest.json";
/** Directory of the generated mod relative to a single request. */
export const RUN_GENERATED_MOD_DIRECTORY = "generated-mod";
/** Stable generated mod identity installed for Studio-authored runs. */
export const STUDIO_RUN_MOD_ID = "mod-swooper-studio-run";
/** Stable database row identity selecting the generated Studio map entry. */
export const STUDIO_RUN_MAP_ROW_ID = "MAP_STUDIO_RUN";
/** Map script path embedded in the generated mod and launch configuration. */
export const STUDIO_RUN_MAP_SCRIPT_PATH = "maps/studio-run.js";

export type RunArtifactId = `run-${string}`;

/** Derives a filesystem-safe artifact identity deterministically from the request id. */
export function createRunArtifactId(requestId: string): RunArtifactId {
  assertSafeRunRequestId(requestId);
  return `run-${sha256Hex(requestId).slice(0, 20)}`;
}

/** Returns the portable workspace path recorded in generation evidence. */
export function logicalRunRequestRoot(requestId: string): string {
  assertSafeRunRequestId(requestId);
  return `.mapgen-studio/run-in-game/${requestId}`;
}

/** Rejects request identities that cannot safely name a workspace directory. */
export function assertSafeRunRequestId(requestId: string): void {
  assertSafeRunStorageId(requestId, "Run in Game request id");
}

/** Validates an arbitrary storage key against the shared request-id grammar. */
export function assertSafeRunStorageId(value: string, label: string): void {
  if (!SAFE_RUN_REQUEST_ID.test(value) || value === "." || value === "..") {
    throw new Error(`${label} is not a safe storage key.`);
  }
}
