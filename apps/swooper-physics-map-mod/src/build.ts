import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyGeneratedFilePlan,
  type GeneratedFilePlan,
} from "@civ7/plugin-files/generated-file-plan";
import type { CatalogRevision } from "@civ7/studio-run-workspace";
import {
  buildSwooperCatalogModFilePlan,
  buildSwooperStudioMapModFilePlan,
} from "@swooper/map-realization";
import {
  admitMapConfigCatalogIds,
  fileNameForConfigId,
  MAP_CONFIG_CATALOG_IDS,
  projectSwooperDeployCatalog,
  projectSwooperMapConfigCatalog,
} from "@swooper/swooper-physics/authoring";
import type { ValidatedMapConfig } from "@swooper/swooper-physics/standard/map-config";
import { plannedInventory, readVerifiedMod } from "./runtime/adapters/local-mod-install.js";
import {
  catalogStagingDirectory,
  savedMapRevision,
  studioMapStaging,
} from "./runtime/file-plan.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const appRoot = resolve(__dirname, "..");

/** Catalog writes pin a revision. Only the starter can check an installed map by ID. */
export async function loadSwooperStudioDeployConfigRegistry(
  options: Readonly<
    { configDirectory: string } & (
      | { saved: CatalogRevision | null }
      | { installedConfigId: string }
    )
  >
): Promise<readonly ValidatedMapConfig[]> {
  const saved = "saved" in options ? options.saved : undefined;
  if (saved === null) return projectSwooperMapConfigCatalog();
  const [configId] = admitMapConfigCatalogIds([
    "installedConfigId" in options ? options.installedConfigId : saved?.configId,
  ]);
  const source = resolve(options.configDirectory, fileNameForConfigId(configId));
  const bytes = await readFile(source);
  if (saved && createHash("sha256").update(bytes).digest("hex") !== saved.sourceSha256) {
    throw new Error("The selected map changed after Save.");
  }
  const value: unknown = JSON.parse(bytes.toString("utf8"));
  return projectSwooperDeployCatalog(MAP_CONFIG_CATALOG_IDS, { configId, value });
}

type Selection =
  { mode: "studio" | "release"; saved: CatalogRevision | null } | typeof studioMapStaging.selection;

/** Stage each complete plan and its own inventory as separate siblings. */
async function stageMod(outputRoot: string, plan: GeneratedFilePlan, selection: Selection) {
  const inventory = { ...selection, files: plannedInventory(plan) };
  await applyGeneratedFilePlan(plan, { outputRoot });
  readVerifiedMod(
    outputRoot,
    inventory.files,
    selection.mode === "studio-map" ? "Studio map output" : "catalog output"
  );
  await applyGeneratedFilePlan(
    {
      exclusiveSets: [],
      files: [
        {
          relativePath: `${basename(outputRoot)}.json`,
          content: `${JSON.stringify(inventory, null, 2)}\n`,
        },
      ],
    },
    { outputRoot: dirname(outputRoot) }
  );
}

/** Stage the initial map registration without touching the installed draft. */
export function stageStudioMap(appRoot: string) {
  return stageMod(
    resolve(appRoot, studioMapStaging.directory),
    buildSwooperStudioMapModFilePlan(),
    studioMapStaging.selection
  );
}

/** Record the producer's plan beside the tree, never by scanning files left in it. */
export async function stageCatalog(
  appRoot: string,
  plan: GeneratedFilePlan,
  studioDeploy: boolean,
  saved: CatalogRevision | null
): Promise<void> {
  const outputRoot = resolve(appRoot, catalogStagingDirectory(studioDeploy));
  await stageMod(outputRoot, plan, { mode: studioDeploy ? "studio" : "release", saved });
}

async function main(): Promise<void> {
  const [mode, configDirectory, ...rest] = process.argv.slice(2);
  if (mode === "--studio-map" && configDirectory === undefined) {
    await stageStudioMap(appRoot);
    console.log("Staged the optional Studio map.");
    return;
  }
  const studioDeploy = mode === "--studio-deploy";
  if (
    rest.length ||
    (studioDeploy ? !configDirectory : mode !== "--release" || configDirectory !== undefined)
  ) {
    throw new Error(
      "Usage: bun ./src/build.ts --release | --studio-map | --studio-deploy <config-directory>"
    );
  }
  const saved = studioDeploy
    ? savedMapRevision(
        process.env.SWOOPER_STUDIO_DEPLOY_CONFIG_ID,
        process.env.SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256
      )
    : null;
  const configs = studioDeploy
    ? await loadSwooperStudioDeployConfigRegistry({
        configDirectory,
        saved,
      })
    : projectSwooperMapConfigCatalog();
  const plan = buildSwooperCatalogModFilePlan({ configs });
  await stageCatalog(appRoot, plan, studioDeploy, saved);

  console.log(
    `Built ${configs.length} Swooper map configs: ${configs
      .map((config) => config.canonicalConfig.id)
      .join(", ")}`
  );
}

if (import.meta.main) {
  await main();
}
