import {
  type DeployResult,
  deployMod,
  type Installation,
  listMods,
  resolveModsDir,
  tryAcquireInstallation,
} from "@civ7/plugin-mods";

declare const inputDir: string;
declare const home: string;
const { modsDir } = resolveModsDir({ platform: "darwin", home });
const names: string[] = listMods(modsDir);
const result: DeployResult = deployMod({ inputDir, modId: "example", modsDir });
const installed: string = result.targetDir;
const claim: Installation | undefined = tryAcquireInstallation(modsDir);
if (claim) {
  claim.assertOwned();
  // @ts-expect-error Readback must always check the original destination.
  claim.assertOwned("restore");
  const receipt: DeployResult = claim.deploy({ inputDir, modId: "example" });
  // @ts-expect-error Only the claimed destination may be deployed to.
  claim.deploy({ inputDir, modId: "example", modsDir });
  claim.release();
}

// @ts-expect-error A host must supply platform and profile inputs.
resolveModsDir();
// @ts-expect-error Listing cannot fall back to a process profile.
listMods();
// @ts-expect-error Installation must use the destination selected by the host.
deployMod({ inputDir, modId: "example" });
