import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { buildSwooperCatalogModFilePlan } from "@civ7/map-realization";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { stageMod } from "@civ7/plugin-mods";
import type { CatalogRevision } from "@civ7/studio-run-workspace";
import {
  admitMapConfigCatalogIds,
  fileNameForConfigId,
  MAP_CONFIG_CATALOG_IDS,
  projectSwooperDeployCatalog,
  projectSwooperMapConfigCatalog,
} from "@swooper/swooper-physics/authoring";
import type { ValidatedMapConfig } from "@swooper/swooper-physics/standard/map-config";
import { mapFiles } from "./plans/heartlands.js";
import { packFiles } from "./plans/pack.js";
import { project, recipe } from "./products/heartlands.js";
import { isRelease, type Release, releases } from "./products/releases.js";
import { catalogSelection, catalogStagingDirectory, savedMapRevision } from "./products/swooper.js";
import { readProjectMembers } from "./sources.js";

const appRoot = resolve(import.meta.dirname, "..");
const repoRoot = resolve(appRoot, "../..");

/** A saved deployment pins the selected project source before rendering. */
export async function loadSwooperStudioDeployConfigRegistry(
  options: Readonly<{ configDirectory: string; saved: CatalogRevision | null }>
): Promise<readonly ValidatedMapConfig[]> {
  const { saved } = options;
  if (saved === null) return projectSwooperMapConfigCatalog();
  const [configId] = admitMapConfigCatalogIds([saved.configId]);
  const source = resolve(options.configDirectory, fileNameForConfigId(configId));
  const bytes = await readFile(source);
  if (createHash("sha256").update(bytes).digest("hex") !== saved.sourceSha256) {
    throw new Error("The selected map changed after Save.");
  }
  const value: unknown = JSON.parse(bytes.toString("utf8"));
  return projectSwooperDeployCatalog(MAP_CONFIG_CATALOG_IDS, { configId, value });
}

/** Record the producer's plan beside the tree, never by scanning files left in it. */
export async function stageCatalog(
  appRoot: string,
  plan: GeneratedFilePlan,
  studioDeploy: boolean,
  saved: CatalogRevision | null
): Promise<void> {
  const outputRoot = resolve(appRoot, catalogStagingDirectory(studioDeploy));
  await stageMod(outputRoot, plan, catalogSelection(studioDeploy, saved), "catalog output");
}

/** Plan the chosen release from its catalog or explicit list of project configurations. */
export async function releaseFiles(slug: Release, root: string) {
  const selection = releases[slug];
  if (selection.mode === "pack") {
    return packFiles(selection, await readProjectMembers(root, selection.members));
  }
  if (slug === "heartlands") {
    const members = project.memberIds.map((configId) => ({ recipe, configId }));
    return mapFiles(await readProjectMembers(root, members));
  }
  return buildSwooperCatalogModFilePlan({ configs: projectSwooperMapConfigCatalog() });
}

if (import.meta.main) {
  const [slug, ...extra] = process.argv.slice(2);
  if (!slug || extra.length || (slug !== "studio" && !isRelease(slug)))
    throw new Error("Expected one map release or the studio reference.");
  const saved = savedMapRevision(
    process.env.SWOOPER_STUDIO_DEPLOY_CONFIG_ID,
    process.env.SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256
  );
  if (slug === "studio") {
    const configs = await loadSwooperStudioDeployConfigRegistry({
      configDirectory: resolve(repoRoot, "packages/swooper-physics/src/maps/configs"),
      saved,
    });
    await stageCatalog(appRoot, buildSwooperCatalogModFilePlan({ configs }), true, saved);
    console.log("Staged the standalone Studio reference.");
  } else {
    if (saved) throw new Error("Only a Studio build accepts a saved map revision.");
    const output = resolve(appRoot, "dist", slug);
    await stageMod(output, await releaseFiles(slug, repoRoot), releases[slug]);
    console.log(`Built ${releases[slug].modId} in ${output}.`);
  }
}
