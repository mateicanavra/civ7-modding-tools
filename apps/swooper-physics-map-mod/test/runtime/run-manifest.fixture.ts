import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  prepareStudioRunManifestFile,
  RUN_GENERATION_MANIFEST_FILE,
  type StudioRunGenerationManifestInput,
} from "@civ7/studio-run-workspace";

/** Place a real input file for the generator without depending on Studio's host. */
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
