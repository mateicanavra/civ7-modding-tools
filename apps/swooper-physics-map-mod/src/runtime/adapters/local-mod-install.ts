import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import {
  type DeployResult,
  deployMod,
  resolveModsDir,
  tryAcquireInstallation,
} from "@civ7/plugin-mods";
import {
  type CatalogRevision,
  catalogInstallPlan,
  STUDIO_RUN_MOD_ID,
  SWOOPER_PHYSICS_MOD_ID,
} from "@civ7/studio-run-workspace";
import {
  buildSwooperCatalogModFilePlan,
  buildSwooperStudioMapModFilePlan,
} from "@swooper/map-realization";
import type { ValidatedMapConfig } from "@swooper/swooper-physics/standard/map-config";
import { studioMapStaging } from "../file-plan.js";

/** Derive the expected paths and hashes from the render plan, never from the destination. */
export function plannedInventory(plan: GeneratedFilePlan) {
  return plan.files.map(({ relativePath, content }) => ({
    path: relativePath,
    sha256: createHash("sha256").update(content).digest("hex"),
  }));
}

/** Read only the producer's regular files. Reject redirected entries and unplanned siblings. */
export function readVerifiedMod(
  root: string,
  files: ReturnType<typeof plannedInventory>,
  label: string
) {
  const expected = new Map(files.map(({ path, sha256 }) => [path, sha256]));
  const snapshot: { relativePath: string; content: Buffer }[] = [];
  if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory())
    throw new Error(`Missing or invalid ${label}: ${root}`);
  function visit(directory: string, prefix: string) {
    for (const name of readdirSync(directory)) {
      const path = join(directory, name);
      const relativePath = prefix + name;
      const info = lstatSync(path);
      if (info.isDirectory()) {
        visit(path, relativePath + "/");
        continue;
      }
      if (!info.isFile() || info.nlink !== 1 || !expected.has(relativePath)) {
        throw new Error(`Unexpected ${label}: ${relativePath}. Inspect the directory.`);
      }
      const content = readFileSync(path);
      if (createHash("sha256").update(content).digest("hex") !== expected.get(relativePath)) {
        throw new Error(`Changed ${label}: ${relativePath}`);
      }
      expected.delete(relativePath);
      snapshot.push({ relativePath, content });
    }
  }
  visit(root, "");
  if (expected.size) throw new Error(`Missing ${label}: ${expected.keys().next().value}`);
  return snapshot;
}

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
