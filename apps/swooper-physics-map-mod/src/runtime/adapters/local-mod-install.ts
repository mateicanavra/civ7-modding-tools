import { lstatSync, readFileSync } from "node:fs";
import { type DeployResult, deployMod, resolveModsDir } from "@civ7/plugin-mods";
import { type CatalogRevision, catalogInstallPlan } from "@civ7/studio-run-workspace";

/** Verify the selected revision first. The installer checks every staged path and digest. */
export function installLocalSwooperPhysicsMod(options: {
  inputDir: string;
  saved: CatalogRevision | null;
  modsDir?: string;
}): DeployResult {
  const file = `${options.inputDir}.json`;
  if (!lstatSync(file).isFile()) throw new Error("Expected a regular catalog inventory.");
  const plan = catalogInstallPlan(JSON.parse(readFileSync(file, "utf8")), options.saved);
  return deployMod({
    inputDir: options.inputDir,
    ...plan,
    modsDir:
      options.modsDir ??
      resolveModsDir({
        platform: process.platform,
        home: process.env.HOME,
        userProfile: process.env.USERPROFILE,
      }).modsDir,
  });
}
