import { createHash } from "node:crypto";
import { constants, type Stats } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { STUDIO_RUN_MAP_SCRIPT_PATH, studioRunMapScriptHeader } from "@civ7/studio-run-workspace";
import type {
  RunInGameFileContentEvidence,
  RunInGameFileIdentity,
} from "@civ7/studio-run-workspace/materialization-evidence";

type RunInGameRequiredContentMarker = Readonly<{
  id: string;
  marker: string;
}>;

/** Check the complete generated output, but read only the registered script from the installed host. */
export async function snapshotRunMod(
  root: string,
  input: {
    generationManifestDigest: string;
    requestId: string;
    canonicalConfigDigest: string;
    launchEnvelopeDigest: string;
  },
  signal?: AbortSignal,
  source: "generated" | "installed" = "generated"
) {
  signal?.throwIfAborted();
  const header = Buffer.from(studioRunMapScriptHeader(input.generationManifestDigest));
  const path = resolve(root, STUDIO_RUN_MAP_SCRIPT_PATH);
  const maps = dirname(path);
  for (const [dir, child] of [
    [root, maps],
    [maps, path],
  ] as const) {
    if (!(await lstat(dir)).isDirectory()) throw new Error("Unexpected script directory.");
    if (source === "generated") {
      const entries = await readdir(dir);
      if (entries.length !== 1 || entries[0] !== basename(child))
        throw new Error("Run files changed from the admitted plan.");
    }
  }
  signal?.throwIfAborted();
  const { bytes, metadata } = await readStableFile(path);
  signal?.throwIfAborted();
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const text = bytes.toString("utf8");
  const identity: RunInGameFileIdentity = {
    path,
    sha256,
    sizeBytes: bytes.length,
    mtimeMs: metadata.mtimeMs,
    mtimeIso: metadata.mtime.toISOString(),
  };
  const content: RunInGameFileContentEvidence = {
    path,
    markers: runInGameRequiredMaterializationMarkers(input).map(({ id, marker }) => ({
      id,
      marker,
      present: text.includes(marker),
    })),
  };
  return {
    files: [{ path: STUDIO_RUN_MAP_SCRIPT_PATH, sha256, sizeBytes: bytes.length }],
    script: { identity, content, matchesManifest: bytes.subarray(0, header.length).equals(header) },
  };
}

/** Identifies the three strings to look for in the script bytes. */
function runInGameRequiredMaterializationMarkers(args: {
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
    const handle = await open(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
    );
    try {
      const before = await handle.stat({ bigint: false });
      if (!before.isFile() || before.nlink !== 1) throw new Error("Invalid script file.");
      const bytes = await handle.readFile();
      const after = await handle.stat({ bigint: false });
      if (
        sameFileSnapshot(before, after) &&
        sameFileSnapshot(after, await lstat(path)) &&
        bytes.byteLength === after.size
      ) {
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
