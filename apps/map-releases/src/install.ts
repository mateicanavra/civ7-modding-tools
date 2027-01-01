import { resolve } from "node:path";
import { installStagedMod, resolveModsDir } from "@civ7/plugin-mods";
import type { CatalogRevision } from "@civ7/studio-run-workspace";
import { type Release, releases } from "./products/releases.js";
import { catalogSelection } from "./products/swooper.js";

function destination(env: NodeJS.ProcessEnv) {
  return resolveModsDir({
    platform: process.platform,
    override: env.CIV7_MODS_DIR,
    home: env.HOME,
    userProfile: env.USERPROFILE,
  }).modsDir;
}

/** Install the selected built snapshot, independent of later changes to project files. */
export function installRelease(
  slug: Release,
  env: NodeJS.ProcessEnv,
  appRoot = resolve(import.meta.dirname, "..")
) {
  return installStagedMod({
    inputDir: resolve(appRoot, "dist", slug),
    modsDir: destination(env),
    selection: releases[slug],
  });
}

/** Install the Swooper reference only when its receipt matches the requested catalog revision. */
export function installLocalSwooperPhysicsMod(options: {
  inputDir: string;
  saved: CatalogRevision | null;
  modsDir?: string;
}) {
  return installStagedMod({
    inputDir: options.inputDir,
    selection: catalogSelection(options.saved !== null, options.saved),
    modsDir: options.modsDir ?? destination(process.env),
  });
}
