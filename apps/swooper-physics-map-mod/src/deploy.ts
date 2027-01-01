import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { installLocalSwooperPhysicsMod } from "./runtime/adapters/local-mod-install.js";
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
  if (rest.length || (mode !== "--release" && mode !== "--studio-deploy")) {
    throw new Error("Usage: bun ./src/deploy.ts --release | --studio-deploy");
  }
  const configId = process.env.SWOOPER_STUDIO_DEPLOY_CONFIG_ID;
  const sourceSha256 = process.env.SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256;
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
