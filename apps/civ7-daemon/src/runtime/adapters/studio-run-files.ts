import { constants } from "node:fs";
import { lstat, mkdir, open, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";
import {
  assertSafeRunRequestId,
  parseStudioRunManifestFile,
  prepareStudioRunManifestFile,
  RUN_GENERATED_MOD_DIRECTORY,
  RUN_GENERATION_MANIFEST_FILE,
  type StudioRunGenerationManifest,
  type StudioRunGenerationManifestInput,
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

/** Never create the request through a redirected workspace ancestor. */
async function ensureWorkspace(path: string): Promise<void> {
  const entry = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!entry) {
    await ensureWorkspace(dirname(path));
    await mkdir(path, { mode: 0o700 });
  } else if (!entry.isDirectory() || (await realpath(path)) !== path) {
    throw new Error("Expected a real run workspace directory.");
  }
}

/** Return a check that the path still names the same private directory after each await. */
export async function bindRunDirectory(path: string) {
  const original = await lstat(path, { bigint: true });
  if (!original.isDirectory() || (original.mode & 0o077n) !== 0n || (await realpath(path)) !== path)
    throw new Error("Expected a private request workspace directory.");
  return async () => {
    const current = await lstat(path, { bigint: true });
    if (
      !current.isDirectory() ||
      current.dev !== original.dev ||
      current.ino !== original.ino ||
      (current.mode & 0o077n) !== 0n ||
      (await realpath(path)) !== path
    )
      throw new Error("Run workspace was replaced.");
  };
}

/** Snapshot before yielding, then create the request's evidence exactly once. */
export async function writeStudioRunGenerationManifest(
  args: Readonly<{
    manifestInput: StudioRunGenerationManifestInput;
    workspaceRoot: string;
    signal?: AbortSignal;
  }>
) {
  args.signal?.throwIfAborted();
  const paths = studioRunWorkspacePaths(args.manifestInput.requestId, args);
  const { reference, text } = prepareStudioRunManifestFile(args.manifestInput);
  await ensureWorkspace(paths.workspaceRoot);
  args.signal?.throwIfAborted();
  await mkdir(paths.requestRoot, { mode: 0o700 }).catch((cause) => {
    throw new Error("Cannot create a fresh request workspace.", { cause });
  });
  const checkRoot = await bindRunDirectory(paths.requestRoot);
  const path = paths.generationManifestPath;
  const expected = Buffer.from(text);
  await writeFile(path, expected, {
    flag: "wx",
    mode: 0o600,
    signal: args.signal,
  });
  async function verify() {
    await checkRoot();
    const bytes = await readManifestBytes(path);
    if (!bytes.equals(expected)) throw new Error("Run generation input changed after admission.");
  }
  await verify();
  // The parser freezes the full snapshot. Only the directory and bytes can change between checks.
  const manifest = parseStudioRunManifestFile(text, basename(paths.requestRoot));
  return {
    path,
    ...reference,
    async read() {
      await verify();
      return manifest;
    },
  };
}

/** Read only the supplied request's manifest, never a sibling or a link. */
export async function readStudioRunGenerationManifest(
  path: string
): Promise<StudioRunGenerationManifest> {
  const bytes = await readManifestBytes(path);
  return parseStudioRunManifestFile(bytes.toString("utf8"), basename(dirname(path)));
}

async function readManifestBytes(path: string) {
  const requestRoot = dirname(path);
  const info = await lstat(path, { bigint: true });
  if (
    basename(path) !== RUN_GENERATION_MANIFEST_FILE ||
    (await realpath(requestRoot)) !== requestRoot ||
    !info.isFile() ||
    info.nlink !== 1n
  )
    throw new Error("Expected the generation manifest file in its request workspace.");
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const file = await handle.stat({ bigint: true });
    if (
      file.dev !== info.dev ||
      file.ino !== info.ino ||
      file.nlink !== 1n ||
      (file.mode & 0o077n) !== 0n
    )
      throw new Error("Expected a private manifest in the request workspace.");
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}
