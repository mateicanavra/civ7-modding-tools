import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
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
declare const files: GeneratedFilePlan["files"];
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
  const generated: DeployResult = claim.deployFiles({ modId: "example", files });
  claim.deployFiles({ modId: "example", files, assertFresh: () => undefined });
  // @ts-expect-error A Promise cannot authorize synchronous promotion.
  claim.deployFiles({ modId: "example", files, assertFresh: async () => undefined });
  // @ts-expect-error The owner gets no staging capability.
  claim.deployFiles({ modId: "example", files, assertFresh: (path: string) => undefined });
  // @ts-expect-error Only generated inputs have a freshness check.
  claim.deploy({ modId: "example", inputDir, assertFresh: () => undefined });
  // @ts-expect-error Generated files share the original destination.
  claim.deployFiles({ modId: "example", files, modsDir });
  // @ts-expect-error The installation derives its own inventory from the supplied bytes.
  claim.deployFiles({ modId: "example", files, expectedFiles: [] });
  claim.release();
}

// @ts-expect-error A host must supply platform and profile inputs.
resolveModsDir();
// @ts-expect-error Listing cannot fall back to a process profile.
listMods();
// @ts-expect-error Installation must use the destination selected by the host.
deployMod({ inputDir, modId: "example" });
// @ts-expect-error Only the holder of a claim can install generated files directly.
deployMod({ files, modId: "example", modsDir });
