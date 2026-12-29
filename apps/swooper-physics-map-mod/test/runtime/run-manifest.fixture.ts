import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import {
  parseStudioRunManifestFile,
  prepareStudioRunManifestFile,
  RUN_GENERATION_MANIFEST_FILE,
  type StudioRunGenerationManifest,
  type StudioRunGenerationManifestInput,
} from "@civ7/studio-run-workspace";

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

/** Write a request manifest for parity checks without starting Studio. */
export async function writeRunManifestFixture({
  manifestInput,
  workspaceRoot,
}: Readonly<{
  manifestInput: StudioRunGenerationManifestInput;
  workspaceRoot: string;
}>) {
  const { text, reference } = prepareStudioRunManifestFile(manifestInput);
  const root = join(workspaceRoot, manifestInput.requestId);
  const path = join(root, RUN_GENERATION_MANIFEST_FILE);
  await mkdir(root, { recursive: true });
  await writeFile(path, text, { flag: "wx" });
  return { path, ...reference };
}
