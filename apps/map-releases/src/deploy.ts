import { isAbsolute, resolve } from "node:path";

import { installLocalSwooperPhysicsMod, installRelease } from "./install.js";
import { isRelease } from "./products/releases.js";
import { catalogStagingDirectory, savedMapRevision } from "./products/swooper.js";

const appRoot = resolve(import.meta.dirname, "..");

/** Standalone deployment claims the explicitly selected installation itself. */
export function studioModsDirectory(directory: string | undefined): string {
  if (!directory || !isAbsolute(directory)) {
    throw new Error("Studio deployment requires an absolute SWOOPER_STUDIO_DEPLOY_MODS_DIR.");
  }
  return directory;
}

if (import.meta.main) {
  const [slug, ...extra] = process.argv.slice(2);
  if (!slug || extra.length || (slug !== "studio" && slug !== "named" && !isRelease(slug)))
    throw new Error("Expected one map release, named releases or studio.");
  const saved = savedMapRevision(
    process.env.SWOOPER_STUDIO_DEPLOY_CONFIG_ID,
    process.env.SWOOPER_STUDIO_DEPLOY_SOURCE_SHA256
  );
  if (slug === "studio") {
    if (!saved) throw new Error("Studio deployment requires a saved map revision.");
    const result = installLocalSwooperPhysicsMod({
      inputDir: resolve(appRoot, catalogStagingDirectory(true)),
      saved,
      modsDir: studioModsDirectory(process.env.SWOOPER_STUDIO_DEPLOY_MODS_DIR),
    });
    console.log(`Installed ${result.filesCopied} files in ${result.targetDir}.`);
  } else {
    if (saved) throw new Error("Only a Studio deployment accepts a saved map revision.");
    // The workspace deploy command is deliberately limited to the two original releases.
    const products = slug === "named" ? (["swooper", "heartlands"] as const) : ([slug] as const);
    for (const product of products) {
      const result = installRelease(product, process.env);
      console.log(`Installed ${result.filesCopied} files in ${result.targetDir}.`);
    }
  }
}
