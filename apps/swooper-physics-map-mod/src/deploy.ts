import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SWOOPER_MAPS_MOD_DEFINITION } from "@swooper/swooper-physics/mod-definition";
import { loadSwooperStudioDeployConfigRegistry } from "./build.js";
import {
  installLocalSwooperPhysicsMod,
  installStudioMap,
} from "./runtime/adapters/local-mod-install.js";
import { catalogStagingDirectory, savedMapRevision } from "./runtime/file-plan.js";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Standalone deployment claims the explicitly selected installation itself. */
export function studioModsDirectory(directory: string | undefined): string {
  if (!directory || !isAbsolute(directory)) {
    throw new Error("Studio deployment requires an absolute SWOOPER_STUDIO_DEPLOY_MODS_DIR.");
  }
  return directory;
}

async function main(): Promise<void> {
  const [mode, ...rest] = process.argv.slice(2);
  if (
    rest.length ||
    (mode !== "--release" && mode !== "--studio-deploy" && mode !== "--studio-map")
  ) {
    throw new Error("Usage: bun ./src/deploy.ts --release | --studio-deploy | --studio-map");
  }
  const configId = process.env.SWOOPER_STUDIO_DEPLOY_CONFIG_ID;
  const sourceSha256 = process.env.SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256;
  if (mode === "--studio-map") {
    const modsDir = studioModsDirectory(process.env.SWOOPER_STUDIO_DEPLOY_MODS_DIR);
    const configs = await loadSwooperStudioDeployConfigRegistry({
      configDirectory: resolve(appRoot, "../../packages/swooper-physics/src/maps/configs"),
      ...(configId !== undefined && sourceSha256 === undefined
        ? { installedConfigId: configId }
        : { saved: savedMapRevision(configId, sourceSha256) }),
    });
    const result = installStudioMap({ appRoot, modsDir, configs });
    console.log(
      `Installed Swooper Studio Map at ${result.targetDir}. In Add-Ons, enable ${SWOOPER_MAPS_MOD_DEFINITION.name} and Swooper Studio Map.`
    );
    return;
  }
  const saved = savedMapRevision(configId, sourceSha256);
  const studioDeploy = mode === "--studio-deploy";
  if (studioDeploy !== (saved !== null)) {
    throw new Error("Only a Studio deployment accepts and requires a saved map revision.");
  }
  const result = installLocalSwooperPhysicsMod({
    inputDir: resolve(appRoot, catalogStagingDirectory(studioDeploy)),
    saved,
    ...(studioDeploy
      ? { modsDir: studioModsDirectory(process.env.SWOOPER_STUDIO_DEPLOY_MODS_DIR) }
      : {}),
  });
  console.log(`Deployed ${result.filesCopied} files to ${result.targetDir}`);
}

if (import.meta.main) {
  await main();
}
