import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  buildSwooperCatalogModFilePlan,
  buildSwooperStudioMapModFilePlan,
} from "@civ7/map-realization";
import {
  type DeployResult,
  installStagedMod,
  plannedInventory,
  readVerifiedMod,
  resolveModsDir,
  tryAcquireInstallation,
} from "@civ7/plugin-mods";
import {
  type CatalogRevision,
  STUDIO_RUN_MOD_ID,
  SWOOPER_PHYSICS_MOD_ID,
} from "@civ7/studio-run-workspace";
import type { ValidatedMapConfig } from "@swooper/swooper-physics/standard/map-config";
import { studioMapStaging } from "../file-plan.js";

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

/** Only the initial registration belongs here. Run owns all later draft replacements. */
export function installStudioMap(options: {
  appRoot: string;
  modsDir: string;
  configs: readonly ValidatedMapConfig[];
}) {
  const { appRoot, modsDir, configs } = options;
  if (!isAbsolute(modsDir)) throw new Error("An absolute Mods directory is required.");
  const input = join(appRoot, studioMapStaging.directory);
  const manifest = input + ".json";
  const expected = plannedInventory(buildSwooperStudioMapModFilePlan());
  if (
    !lstatSync(manifest).isFile() ||
    !isDeepStrictEqual(JSON.parse(readFileSync(manifest, "utf8")), {
      ...studioMapStaging.selection,
      files: expected,
    })
  ) {
    throw new Error(
      "Studio map inventory does not match the current starter. Rebuild the Studio map."
    );
  }
  const files = readVerifiedMod(input, expected, "Studio map output");
  const dependency = plannedInventory(buildSwooperCatalogModFilePlan({ configs }));
  const path = realpathSync.native(modsDir);
  const { dev, ino } = lstatSync(path, { bigint: true });
  const claim = tryAcquireInstallation(modsDir, { requireExisting: { path, dev, ino } });
  if (!claim) throw new Error("Another operation owns this Mods installation.");
  try {
    const verifyDependency = () => {
      try {
        readVerifiedMod(join(path, SWOOPER_PHYSICS_MOD_ID), dependency, "Swooper Maps dependency");
      } catch (cause) {
        throw new Error(
          "Swooper Maps is missing or differs from the selected catalog. Set SWOOPER_STUDIO_DEPLOY_CONFIG_ID to the installed map ID for a saved catalog. Use Check installation in Studio to compare the project and installed files.",
          { cause }
        );
      }
    };
    function requireAbsent() {
      if (lstatSync(join(path, STUDIO_RUN_MOD_ID), { throwIfNoEntry: false })) {
        throw new Error(
          "The Studio map destination already exists. Left it unchanged to preserve any draft."
        );
      }
    }
    requireAbsent();
    verifyDependency();
    const result = claim.deployFiles({
      modId: STUDIO_RUN_MOD_ID,
      files,
      assertFresh() {
        verifyDependency();
        requireAbsent();
      },
    });
    try {
      readVerifiedMod(join(path, STUDIO_RUN_MOD_ID), expected, "installed Studio map");
      verifyDependency();
      claim.assertOwned();
    } catch (cause) {
      throw new Error(
        "The Studio map was installed but could not be verified. Inspect both mods before continuing.",
        { cause }
      );
    }
    return result;
  } finally {
    claim.release();
  }
}
