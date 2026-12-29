import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyGeneratedFilePlan,
  type GeneratedFilePlan,
} from "@civ7/plugin-files/generated-file-plan";
import type { CatalogRevision } from "@civ7/studio-run-workspace";
import {
  admitMapConfigCatalogIds,
  fileNameForConfigId,
  MAP_CONFIG_CATALOG_IDS,
  projectSwooperDeployCatalog,
  projectSwooperMapConfigCatalog,
} from "@swooper/swooper-physics/authoring";
import type { ValidatedMapConfig } from "@swooper/swooper-physics/standard/map-config";
import {
  buildSwooperCatalogModFilePlan,
  catalogStagingDirectory,
  renderSwooperCatalogMapSource,
  savedMapRevision,
} from "./runtime/file-plan.js";
import { bundleCiv7MapScript } from "./runtime/map-script/compiler.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const appRoot = resolve(__dirname, "..");

/**
 * Builds the deploy-only registry used by catalog deployment. Run in Game does
 * not pass through this registry: its selected canonical envelope is owned by
 * the request-local generation manifest.
 */
export async function loadSwooperStudioDeployConfigRegistry(
  options: Readonly<{
    configDirectory: string;
    saved: CatalogRevision | null;
  }>
): Promise<readonly ValidatedMapConfig[]> {
  const { saved } = options;
  if (!saved) return projectSwooperMapConfigCatalog();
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
  const inventory = {
    mode: studioDeploy ? "studio" : "release",
    saved,
    files: plan.files.map(({ relativePath, content }) => ({
      path: relativePath,
      sha256: createHash("sha256").update(content).digest("hex"),
    })),
  };
  await applyGeneratedFilePlan(plan, { outputRoot });
  // Nx caches the entire output tree, including files outside the renderer's cleanup sets.
  const expected = new Map(inventory.files.map(({ path, sha256 }) => [path, sha256]));
  for (const entry of await readdir(outputRoot, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const file = resolve(entry.parentPath, entry.name);
    const key = relative(outputRoot, file).split(sep).join("/");
    if (!entry.isFile() || !expected.has(key)) {
      throw new Error(`Unexpected catalog output: ${key}. Inspect and clean the build directory.`);
    }
    if (
      createHash("sha256")
        .update(await readFile(file))
        .digest("hex") !== expected.get(key)
    ) {
      throw new Error(`Catalog output changed during build: ${key}`);
    }
    expected.delete(key);
  }
  if (expected.size) throw new Error("Missing catalog output during build.");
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
  const mapScripts = await Promise.all(
    configs.map(async (config) => ({
      configId: config.canonicalConfig.id,
      content: await bundleCiv7MapScript({
        source: renderSwooperCatalogMapSource(config),
        sourceName: `${config.canonicalConfig.id}.ts`,
        appRoot,
      }),
    }))
  );
  const plan = buildSwooperCatalogModFilePlan({ configs, mapScripts });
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
