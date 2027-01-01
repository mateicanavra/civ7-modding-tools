import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { type ModFile, planModInstallation } from "@civ7/mod-install";
import {
  applyGeneratedFilePlan,
  type GeneratedFilePlan,
} from "@civ7/plugin-files/generated-file-plan";

/** Derive the expected paths and hashes from the render plan, never from the destination. */
export function plannedInventory(plan: GeneratedFilePlan) {
  return plan.files.map(({ relativePath, content }) => ({
    path: relativePath,
    sha256: createHash("sha256").update(content).digest("hex"),
  }));
}

/** Read only the producer's regular files. Reject redirected entries and unplanned siblings. */
export function readVerifiedMod(root: string, files: readonly ModFile[], label: string) {
  const expected = new Map(files.map(({ path, sha256 }) => [path, sha256]));
  const directories = new Set<string>();
  for (const { path } of files) {
    for (let i = path.indexOf("/"); i >= 0; i = path.indexOf("/", i + 1)) {
      directories.add(path.slice(0, i));
    }
  }
  const snapshot: { relativePath: string; content: Buffer }[] = [];
  if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory())
    throw new Error(`Missing or invalid ${label}: ${root}`);
  function visit(directory: string, prefix: string) {
    for (const name of readdirSync(directory)) {
      const path = join(directory, name);
      const relativePath = prefix + name;
      const info = lstatSync(path);
      if (info.isDirectory() && directories.has(relativePath)) {
        visit(path, relativePath + "/");
        continue;
      }
      if (!info.isFile() || info.nlink !== 1 || !expected.has(relativePath)) {
        throw new Error(`Unexpected ${label}: ${relativePath}. Inspect the directory.`);
      }
      const content = readFileSync(path);
      if (createHash("sha256").update(content).digest("hex") !== expected.get(relativePath)) {
        throw new Error(`Changed ${label}: ${relativePath}`);
      }
      expected.delete(relativePath);
      snapshot.push({ relativePath, content });
    }
  }
  visit(root, "");
  if (expected.size) throw new Error(`Missing ${label}: ${expected.keys().next().value}`);
  return snapshot;
}

/** The caller chooses the destination and revision. The receipt can only confirm them. */
export type StagedModSelection = Readonly<{
  modId: string;
  mode: string;
  [key: string]: unknown;
}>;

/** Write evidence beside the output only after the entire package matches its plan. */
export async function stageMod(
  outputRoot: string,
  plan: GeneratedFilePlan,
  selection: StagedModSelection,
  label = "mod output"
) {
  const files = plannedInventory(plan);
  planModInstallation({ modId: selection.modId, files });
  const content = `${JSON.stringify({ ...selection, files }, null, 2)}\n`;
  await applyGeneratedFilePlan(plan, { outputRoot });
  readVerifiedMod(outputRoot, files, label);
  await applyGeneratedFilePlan(
    {
      exclusiveSets: [],
      files: [{ relativePath: `${basename(outputRoot)}.json`, content }],
    },
    { outputRoot: dirname(outputRoot) }
  );
}

export function stagedModInput(inputDir: string, selection: StagedModSelection) {
  const file = `${inputDir}.json`;
  const info = lstatSync(file);
  if (!info.isFile() || info.nlink !== 1) throw new Error("Expected a regular mod inventory.");
  const inventory: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (
    !inventory ||
    typeof inventory !== "object" ||
    !("files" in inventory) ||
    !Array.isArray(inventory.files)
  ) {
    throw new Error("Invalid catalog inventory.");
  }
  const { files, ...actual } = inventory;
  if (!isDeepStrictEqual(actual, selection)) {
    throw new Error("The built mod does not match the requested deployment.");
  }
  // deployMod snapshots and validates every path and digest before claiming the destination.
  return { inputDir, modId: selection.modId, expectedFiles: files };
}
