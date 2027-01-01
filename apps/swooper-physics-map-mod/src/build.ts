import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSwooperCatalogModFilePlan } from "@civ7/map-realization";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { stageMod } from "@civ7/plugin-mods";
import { type CatalogRevision, SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";
import {
  admitMapConfigCatalogIds,
  fileNameForConfigId,
  MAP_CONFIG_CATALOG_IDS,
  projectSwooperDeployCatalog,
  projectSwooperMapConfigCatalog,
} from "@swooper/swooper-physics/authoring";
import type { ValidatedMapConfig } from "@swooper/swooper-physics/standard/map-config";
import { catalogStagingDirectory, savedMapRevision } from "./runtime/file-plan.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const appRoot = resolve(__dirname, "..");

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
  await stageMod(
    outputRoot,
    plan,
    {
      modId: SWOOPER_PHYSICS_MOD_ID,
      mode: studioDeploy ? "studio" : "release",
      saved,
    },
    "catalog output"
  );
}

async function main(): Promise<void> {
  const [mode, configDirectory, ...rest] = process.argv.slice(2);
  const studioDeploy = mode === "--studio-deploy";
  if (
    rest.length ||
    (studioDeploy ? !configDirectory : mode !== "--release" || configDirectory !== undefined)
  ) {
    throw new Error("Usage: bun ./src/build.ts --release | --studio-deploy <config-directory>");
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
