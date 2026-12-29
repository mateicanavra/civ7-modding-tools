import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";
import {
  assertSafeRunRequestId,
  parseStudioRunManifestFile,
  prepareStudioRunManifestFile,
  RUN_GENERATED_MOD_DIRECTORY,
  RUN_GENERATION_MANIFEST_FILE,
  type StudioRunGenerationManifest,
  type StudioRunGenerationManifestInput,
  type StudioRunGenerationManifestReference,
} from "@civ7/studio-run-workspace";

/** Resolve one request under the storage root selected at host composition. */
export function studioRunWorkspacePaths(
  requestId: string,
  { workspaceRoot }: Readonly<{ workspaceRoot: string }>
) {
  if (!isAbsolute(workspaceRoot)) throw new Error("Expected an absolute run workspace root.");
  assertSafeRunRequestId(requestId);
  const requestRoot = join(workspaceRoot, requestId);
  return {
    workspaceRoot,
    requestRoot,
    generationManifestPath: join(requestRoot, RUN_GENERATION_MANIFEST_FILE),
    generatedModRoot: join(requestRoot, RUN_GENERATED_MOD_DIRECTORY),
  };
}

/** Snapshot before yielding, then create the request's evidence exactly once. */
export async function writeStudioRunGenerationManifest(
  args: Readonly<{
    manifestInput: StudioRunGenerationManifestInput;
    workspaceRoot: string;
    signal?: AbortSignal;
  }>
): Promise<StudioRunGenerationManifestReference> {
  args.signal?.throwIfAborted();
  const paths = studioRunWorkspacePaths(args.manifestInput.requestId, args);
  const { reference, text } = prepareStudioRunManifestFile(args.manifestInput);
  await mkdir(paths.workspaceRoot, { recursive: true, mode: 0o700 });
  if (!(await lstat(paths.workspaceRoot)).isDirectory()) {
    throw new Error("Expected a real run workspace directory.");
  }
  await mkdir(paths.requestRoot, { recursive: true, mode: 0o700 });
  if (!(await lstat(paths.requestRoot)).isDirectory()) {
    throw new Error("Expected a real request workspace directory.");
  }
  await writeFile(paths.generationManifestPath, text, {
    encoding: "utf8",
    flag: "wx",
    mode: 0o600,
    signal: args.signal,
  });
  return { path: paths.generationManifestPath, ...reference };
}

/** Read only the supplied request's manifest, never a sibling or a link. */
export async function readStudioRunGenerationManifest(
  path: string
): Promise<StudioRunGenerationManifest> {
  const requestRoot = dirname(path);
  if (
    basename(path) !== RUN_GENERATION_MANIFEST_FILE ||
    !(await lstat(requestRoot)).isDirectory() ||
    !(await lstat(path)).isFile()
  ) {
    throw new Error("Expected the generation manifest file in its request workspace.");
  }
  return parseStudioRunManifestFile(await readFile(path, "utf8"), basename(requestRoot));
}
