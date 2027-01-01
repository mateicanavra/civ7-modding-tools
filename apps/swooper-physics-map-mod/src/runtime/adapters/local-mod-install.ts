import { type DeployResult, installStagedMod, resolveModsDir } from "@civ7/plugin-mods";
import { type CatalogRevision, SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";

/** Verify the selected revision first. The installer checks every staged path and digest. */
export function installLocalSwooperPhysicsMod(options: {
  inputDir: string;
  saved: CatalogRevision | null;
  modsDir?: string;
}): DeployResult {
  return installStagedMod({
    inputDir: options.inputDir,
    selection: {
      modId: SWOOPER_PHYSICS_MOD_ID,
      mode: options.saved ? "studio" : "release",
      saved: options.saved,
    },
    modsDir:
      options.modsDir ??
      resolveModsDir({
        platform: process.platform,
        override: process.env.CIV7_MODS_DIR,
        home: process.env.HOME,
        userProfile: process.env.USERPROFILE,
      }).modsDir,
  });
}
