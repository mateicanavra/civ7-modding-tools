import { createHash } from "node:crypto";
import type { Stats } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { STUDIO_RUN_MAP_SCRIPT_PATH, studioRunMapScriptHeader } from "@civ7/studio-run-workspace";
import type {
  RunInGameFileContentEvidence,
  RunInGameFileIdentity,
} from "@civ7/studio-run-workspace/materialization-evidence";

export type RunInGameRequiredContentMarker = Readonly<{
  id: string;
  marker: string;
}>;

/** Hash a mod tree and gather evidence for its map script from the same bytes. */
export async function snapshotRunMod(
  root: string,
  input: {
    generationManifestDigest: string;
    requestId: string;
    canonicalConfigDigest: string;
    launchEnvelopeDigest: string;
  },
  signal?: AbortSignal
) {
  signal?.throwIfAborted();
  const header = Buffer.from(studioRunMapScriptHeader(input.generationManifestDigest));
  const files: Array<{ path: string; sha256: string; sizeBytes: number }> = [];
  const digest = createHash("sha256");
  let script:
    | {
        identity: RunInGameFileIdentity;
        content: RunInGameFileContentEvidence;
        matchesManifest: boolean;
      }
    | undefined;
  const paths = await listFiles(root);
  for (const path of paths) {
    signal?.throwIfAborted();
    const name = relative(root, path).replaceAll("\\", "/");
    const { bytes, metadata } = await readStableFile(path);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    files.push({ path: name, sha256, sizeBytes: bytes.byteLength });
    digest.update(name).update("\0").update(bytes).update("\0");
    if (name === STUDIO_RUN_MAP_SCRIPT_PATH) {
      const text = bytes.toString("utf8");
      script = {
        matchesManifest: bytes.subarray(0, header.length).equals(header),
        identity: {
          path,
          sha256,
          sizeBytes: bytes.byteLength,
          mtimeMs: metadata.mtimeMs,
          mtimeIso: metadata.mtime.toISOString(),
        },
        content: {
          path,
          markers: runInGameRequiredMaterializationMarkers(input).map(({ id, marker }) => ({
            id,
            marker,
            present: text.includes(marker),
          })),
        },
      };
    }
  }
  signal?.throwIfAborted();
  return { fileCount: files.length, digest: digest.digest("hex"), files, script };
}

async function listFiles(root: string): Promise<string[]> {
  if (!(await lstat(root)).isDirectory()) throw new Error("Expected a local mod directory.");
  const entries = await readdir(root, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = resolve(root, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(path)));
    else if (entry.isFile()) files.push(path);
    else throw new Error("Unexpected entry in the generated mod.");
  }
  return files.sort((a, b) => relative(root, a).localeCompare(relative(root, b)));
}

/** Defines the request and config identities that generated materialization must embed. */
export function runInGameRequiredMaterializationMarkers(args: {
  requestId: string;
  canonicalConfigDigest: string;
  launchEnvelopeDigest: string;
}): ReadonlyArray<RunInGameRequiredContentMarker> {
  return [
    {
      id: "run-request-id",
      marker: args.requestId,
    },
    {
      id: "run-canonical-config-digest",
      marker: args.canonicalConfigDigest,
    },
    {
      id: "run-launch-envelope-digest",
      marker: args.launchEnvelopeDigest,
    },
  ];
}

const FILE_EVIDENCE_READ_ATTEMPTS = 3;

async function readStableFile(path: string): Promise<{
  bytes: Buffer;
  metadata: Stats;
}> {
  for (let attempt = 0; attempt < FILE_EVIDENCE_READ_ATTEMPTS; attempt += 1) {
    const handle = await open(path, "r");
    try {
      const before = await handle.stat({ bigint: false });
      const bytes = await handle.readFile();
      const after = await handle.stat({ bigint: false });
      if (sameFileSnapshot(before, after) && bytes.byteLength === after.size) {
        return { bytes, metadata: after };
      }
    } finally {
      await handle.close();
    }
  }
  throw new Error("File changed while Studio was capturing evidence.");
}

function sameFileSnapshot(before: Stats, after: Stats): boolean {
  return (
    before.dev === after.dev &&
    before.ino === after.ino &&
    before.size === after.size &&
    before.mtimeMs === after.mtimeMs &&
    before.ctimeMs === after.ctimeMs
  );
}
