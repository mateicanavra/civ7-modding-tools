import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { installLocalSwooperPhysicsMod } from "./runtime/adapters/local-mod-install.js";
import { catalogStagingDirectory, savedMapRevision } from "./runtime/file-plan.js";

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Standalone Studio deployment claims this directory itself. The daemon runs only the build. */
export function studioModsDirectory(directory: string | undefined): string {
  if (!directory || !isAbsolute(directory)) {
    throw new Error("Studio deployment requires an absolute SWOOPER_STUDIO_DEPLOY_MODS_DIR.");
  }
  return directory;
}

function main(): void {
  const [mode, ...rest] = process.argv.slice(2);
  if (rest.length || (mode !== "--release" && mode !== "--studio-deploy")) {
    throw new Error("Usage: bun ./src/deploy.ts --release | --studio-deploy");
  }
  const saved = savedMapRevision(
    process.env.SWOOPER_STUDIO_DEPLOY_CONFIG_ID,
    process.env.SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256
  );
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
  main();
}
