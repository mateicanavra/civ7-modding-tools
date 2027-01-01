import { resolve } from "node:path";
import { installStagedMod, resolveModsDir } from "@civ7/plugin-mods";
import { selection } from "./product.js";

export function installRelease(env: NodeJS.ProcessEnv) {
  const { modsDir } = resolveModsDir({
    platform: process.platform,
    override: env.CIV7_MODS_DIR,
    home: env.HOME,
    userProfile: env.USERPROFILE,
  });
  return installStagedMod({
    inputDir: resolve(import.meta.dirname, "../dist/mod"),
    modsDir,
    selection,
  });
}

if (import.meta.main) {
  const result = installRelease(process.env);
  console.log(`Installed ${result.filesCopied} files in ${result.targetDir}.`);
}
