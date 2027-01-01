import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import {
  compareInstalledFiles,
  type DeployResult,
  deployMod,
  type Installation,
  listMods,
  observeIdleInstallation,
  readInstalledMod,
  resolveModsDir,
  tryAcquireInstallation,
} from "@civ7/plugin-mods";

declare const inputDir: string;
declare const home: string;
declare const files: GeneratedFilePlan["files"];
const { modsDir } = resolveModsDir({ platform: "darwin", home });
declare const selected: { directory: string; path: string; dev: bigint; ino: bigint };
const recheck: () => void = observeIdleInstallation(selected);
recheck();
// @ts-expect-error The guard also needs the original physical identity.
observeIdleInstallation({ directory: modsDir, path: modsDir });
const observation: "matches" | "differs" | "unavailable" = compareInstalledFiles(selected, {
  modId: "example",
  files,
  assertFresh: () => undefined,
});
// @ts-expect-error A path alone cannot identify the installation.
compareInstalledFiles(modsDir, { modId: "example", files, assertFresh: () => undefined });
// @ts-expect-error A comparison must revalidate its source.
compareInstalledFiles(selected, { modId: "example", files });
// @ts-expect-error No outstanding source read can authorize the answer.
compareInstalledFiles(selected, { modId: "example", files, assertFresh: async () => undefined });
const names: string[] = listMods(modsDir);
const result: DeployResult = deployMod({ inputDir, modId: "example", modsDir });
const installed: string = result.targetDir;
const claim: Installation | undefined = tryAcquireInstallation(modsDir);
if (claim) {
  claim.assertOwned();
  const binding = claim.bindScript({
    uiPaths: ["ui/game.js"],
    modId: "example",
    files,
    scriptPath: "maps/current.js",
  });
  // @ts-expect-error Only a declared script may change under the same registration.
  claim.bindScript({ modId: "example", files, uiPaths: [] });
  if (binding.status === "ready") {
    binding.assertCurrent();
    // @ts-expect-error Promotion requires an independently admitted digest.
    binding.replace({ inputDir });
    // @ts-expect-error The registration binds the destination.
    binding.replace({ inputDir, sha256: "", scriptPath: "ui/game.js" });
  }
  // @ts-expect-error Readback must always check the original destination.
  claim.assertOwned("restore");
  const receipt: DeployResult = claim.deploy({ inputDir, modId: "example" });
  claim.deploy({ modId: "example", inputDir, assertFresh: () => undefined });
  // @ts-expect-error A directory promotion cannot wait on an asynchronous check.
  claim.deploy({ modId: "example", inputDir, assertFresh: async () => undefined });
  // @ts-expect-error Only the claimed destination may be deployed to.
  claim.deploy({ inputDir, modId: "example", modsDir });
  const generated: DeployResult = claim.deployFiles({ modId: "example", files });
  claim.deployFiles({ modId: "example", files, assertFresh: () => undefined });
  // @ts-expect-error A Promise cannot authorize synchronous promotion.
  claim.deployFiles({ modId: "example", files, assertFresh: async () => undefined });
  // @ts-expect-error The owner gets no staging capability.
  claim.deployFiles({ modId: "example", files, assertFresh: (path: string) => undefined });
  // @ts-expect-error A directory reader receives no private staging path either.
  claim.deploy({ modId: "example", inputDir, assertFresh: (path: string) => undefined });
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

readInstalledMod(selected, "example", (manifest) => manifest, claim);
// @ts-expect-error A path is not an installation binding.
readInstalledMod(modsDir, "example", (manifest: string) => manifest);
// @ts-expect-error Discovery must finish synchronously under the same observation.
readInstalledMod(selected, "example", async (manifest) => manifest);
