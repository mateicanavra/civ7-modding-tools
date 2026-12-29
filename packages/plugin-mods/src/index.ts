import { createHash, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { type ModFile, planModInstallation } from "@civ7/mod-install";
import { copyDirectoryRecursive, ensureDirectory } from "@civ7/plugin-files";

/**
 * Information about the OS-specific Civilization VII Mods directory
 * (the in-game install location, not the monorepo 'mods/' folder).
 */
export interface ModsDirInfo {
  platform: NodeJS.Platform;
  modsDir: string;
}

/** Compute a default from the profile values supplied by the native host. */
export function resolveModsDir({
  platform,
  home,
  userProfile,
}: {
  platform: NodeJS.Platform;
  home?: string;
  userProfile?: string;
}): ModsDirInfo {
  if (platform === "win32") {
    // A rooted path without a drive or UNC share still depends on the current drive.
    if (
      !userProfile ||
      !path.win32.isAbsolute(userProfile) ||
      path.win32.parse(userProfile).root.length === 1
    ) {
      throw new Error("Cannot locate Civ7 Mods: expected a fully qualified USERPROFILE.");
    }
    return {
      platform,
      modsDir: path.win32.join(
        userProfile,
        "Documents",
        "My Games",
        "Sid Meier's Civilization VII",
        "Mods"
      ),
    };
  }
  const profile = home || userProfile;
  if (!profile || !path.posix.isAbsolute(profile)) {
    throw new Error("Cannot locate Civ7 Mods: expected an absolute HOME or USERPROFILE.");
  }
  const base =
    platform === "darwin" ? "Library/Application Support/Civilization VII" : ".local/share/civ7";
  return { platform, modsDir: path.posix.join(profile, base, "Mods") };
}

/** List immediate mod directories at the destination supplied by the caller. */
export function listMods(modsDir: string): string[] {
  const target = resolveDestination(modsDir);
  if (!fs.existsSync(target)) return [];
  const entries = fs.readdirSync(target, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name);
}

/** Deploy exactly one mod directory, keeping the last install until the copy is complete. */
export interface DeployOptions {
  inputDir: string;
  modId: string;
  modsDir: string;
  /** Optional snapshot admitted by the caller. Paths are relative, with slash separators. */
  expectedFiles?: readonly ModFile[];
}

export interface DeployResult {
  modsDir: string;
  targetDir: string;
  filesCopied: number;
}

function contains(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

function inventory(root: string, staged: boolean): ModFile[] {
  if (!fs.lstatSync(root).isDirectory()) throw new Error("Expected a mod directory.");
  const files: ModFile[] = [];
  function visit(directory: string, prefix: string) {
    for (const name of fs.readdirSync(directory)) {
      const file = path.join(directory, name);
      const relative = prefix + name;
      const stat = fs.lstatSync(file);
      if (stat.isDirectory()) {
        visit(file, relative + "/");
      } else if (stat.isFile() && (!staged || stat.nlink === 1)) {
        files.push({
          path: relative,
          sha256: createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
        });
      } else {
        throw new Error(`Expected a regular, unlinked mod file: ${relative}`);
      }
    }
  }
  visit(root, "");
  return files;
}

/** Use the same physical parent for listing, replacement and rollback. */
function resolveDestination(dir: string): string {
  if (!dir) throw new Error("Expected a Mods directory.");
  const root = path.parse(dir).root;
  if (path.sep === "\\" && root && (root.length === 1 || !path.isAbsolute(dir))) {
    throw new Error("Expected a relative path or a fully qualified Mods directory.");
  }

  // path.resolve collapses '..' before following links. Refuse a different physical parent.
  const parts = (path.sep === "\\" ? dir.replaceAll("/", path.sep) : dir).split(path.sep);
  const lastParent = parts.lastIndexOf("..");
  if (lastParent >= 0) {
    const parent = parts.slice(0, lastParent + 1).join(path.sep);
    const normalized = path.resolve(parent);
    if (
      !fs.existsSync(parent) ||
      !fs.existsSync(normalized) ||
      fs.realpathSync.native(parent) !== fs.realpathSync.native(normalized)
    ) {
      throw new Error("Ambiguous Mods directory: use its direct path.");
    }
  }

  const absolute = path.resolve(dir);
  let current = absolute;
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) throw new Error(`Missing filesystem root: ${parent}`);
    current = parent;
  }
  return path.join(fs.realpathSync.native(current), path.relative(current, absolute));
}

export interface Installation {
  /** Confirm the original claim and Mods destination after an asynchronous readback. */
  assertOwned(): void;
  deploy(options: Omit<DeployOptions, "modsDir">): DeployResult;
  release(): void;
}

function sameDirectory(directory: string, expected: fs.BigIntStats): boolean {
  const current = fs.lstatSync(directory, { bigint: true, throwIfNoEntry: false });
  return !!current?.isDirectory() && current.dev === expected.dev && current.ino === expected.ino;
}

type ExistingDirectory = Readonly<{ path: string; dev: bigint; ino: bigint }>;

/** A disappeared owner is not permission to take over. */
function claimInstallation(modsDir: string, mods: string, existing?: ExistingDirectory) {
  if (!existing) ensureDirectory(mods);
  const identity = fs.lstatSync(mods, { bigint: true });
  if (!identity.isDirectory()) throw new Error("Expected a Mods directory.");
  if (
    existing &&
    (existing.path !== mods || existing.dev !== identity.dev || existing.ino !== identity.ino)
  )
    throw new Error("The selected Mods directory changed before acquisition.");
  const lock = path.join(path.dirname(mods), `.civ7-install-${identity.dev}-${identity.ino}.lock`);
  const token = path.join(lock, randomUUID());
  try {
    fs.mkdirSync(lock, { mode: 0o700 });
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === "EEXIST") return undefined;
    throw cause;
  }
  try {
    fs.mkdirSync(token, { mode: 0o700 });
  } catch (cause) {
    fs.rmdirSync(lock);
    throw cause;
  }
  const lockIdentity = fs.lstatSync(lock, { bigint: true });
  const tokenIdentity = fs.lstatSync(token, { bigint: true });
  let released = false;
  let deploying = false;
  function verifyClaim() {
    if (released) throw new Error("This installation was released.");
    if (!sameDirectory(lock, lockIdentity) || !sameDirectory(token, tokenIdentity)) {
      throw new Error("Installation ownership changed.");
    }
  }
  function verifyDestination(action: "promote" | "restore" = "promote") {
    verifyClaim();
    // The previous mod can itself contain the alias needed to reach Mods.
    if (
      !sameDirectory(mods, identity) ||
      (action === "promote" && resolveDestination(modsDir) !== mods)
    ) {
      throw new Error("The Mods directory changed during deployment.");
    }
  }
  return {
    assertOwned: () => verifyDestination(),
    deploy(prepare: () => ReturnType<typeof prepareDeployment>) {
      if (deploying) throw new Error("This installation is busy.");
      verifyDestination();
      deploying = true;
      try {
        return replaceMod(prepare(), verifyDestination);
      } finally {
        deploying = false;
      }
    },
    release() {
      if (released) return;
      if (deploying) throw new Error("This installation is busy.");
      verifyClaim();
      // Removal of our unique token must succeed before touching the shared directory.
      fs.rmdirSync(token);
      fs.rmdirSync(lock);
      released = true;
    },
  };
}

/** Supply the selected directory identity to forbid creation or replacement before acquisition. */
export function tryAcquireInstallation(
  modsDir: string,
  options?: { requireExisting: ExistingDirectory }
): Installation | undefined {
  const mods = resolveDestination(modsDir);
  const claim = claimInstallation(modsDir, mods, options?.requireExisting);
  if (!claim) return undefined;
  return {
    assertOwned: claim.assertOwned,
    deploy: (options) => claim.deploy(() => prepareDeployment(options, modsDir, mods)),
    release: claim.release,
  };
}

/** Standalone installs acquire the same claim, but only after read-only path checks. */
export function deployMod(options: DeployOptions): DeployResult {
  const { modsDir } = options;
  const mods = resolveDestination(modsDir);
  const prepared = prepareDeployment(options, modsDir, mods);
  const claim = claimInstallation(modsDir, mods);
  if (!claim) throw new Error("Another operation owns this Mods installation.");
  try {
    return claim.deploy(() => prepared);
  } finally {
    try {
      claim.release();
    } catch (cause) {
      // Preserve the committed receipt or the original failure and recovery path.
      console.warn(`Could not release the installation claim for ${mods}.`, cause);
    }
  }
}

function prepareDeployment(options: Omit<DeployOptions, "modsDir">, modsDir: string, mods: string) {
  const { inputDir, modId, expectedFiles } = options;
  if (!inputDir || !fs.lstatSync(inputDir, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`Expected a mod input directory: ${inputDir}`);
  }
  const source = fs.realpathSync.native(inputDir);
  const plan = planModInstallation({ modId, files: expectedFiles ?? inventory(source, false) });
  const targetDir = path.join(modsDir, plan.modId);
  const candidate = path.join(mods, plan.modId);
  const existing = fs.lstatSync(candidate, { throwIfNoEntry: false });
  if (existing && !existing.isDirectory()) {
    throw new Error(`Expected a mod directory at ${targetDir}`);
  }
  const target = existing ? fs.realpathSync.native(candidate) : candidate;
  if (contains(source, target) || contains(target, source)) {
    throw new Error("Mod input and deployment paths must not overlap.");
  }
  return { inputDir, source, plan, modsDir, mods, targetDir, target, existing };
}

function replaceMod(
  prepared: ReturnType<typeof prepareDeployment>,
  verifyDestination: (action?: "promote" | "restore") => void
): DeployResult {
  const { inputDir, source, plan, modsDir, mods, targetDir, target, existing } = prepared;
  // Never expose a partial copy (or a second active .modinfo) under Mods.
  const stage = fs.mkdtempSync(path.join(path.dirname(mods), `.civ7-${plan.modId}-`));
  const incoming = path.join(stage, "incoming");
  const previous = path.join(stage, "previous");
  let keepBackup = false;
  try {
    const copy = copyDirectoryRecursive(source, incoming, {
      filter: (_, entry) => entry.isFile(),
    });
    if (copy.errors || copy.skippedEntries || !copy.copiedFiles) {
      throw new Error(
        `Incomplete mod copy: ${copy.errors} errors, ${copy.skippedEntries} skipped, ${copy.copiedFiles} copied.`
      );
    }
    // A copy callback only proves one file at that instant. Verify the final staged tree.
    const { filesCopied } = plan.verifyStaged(inventory(incoming, true));
    verifyDestination();
    const current = fs.lstatSync(target, { throwIfNoEntry: false });
    if (
      existing?.dev !== current?.dev ||
      existing?.ino !== current?.ino ||
      (current && !current.isDirectory())
    ) {
      throw new Error("The installed mod changed during staging.");
    }
    if (existing) fs.renameSync(target, previous);
    try {
      // Moving the previous install can hide a link to either directory.
      if (!fs.existsSync(inputDir) || fs.realpathSync.native(inputDir) !== source) {
        throw new Error("The mod input path changed during deployment.");
      }
      verifyDestination();
      fs.renameSync(incoming, target);
    } catch (error) {
      if (existing) {
        keepBackup = true;
        try {
          verifyDestination("restore");
          if (fs.lstatSync(target, { throwIfNoEntry: false })) throw new Error("Target occupied.");
          fs.renameSync(previous, target);
          keepBackup = false;
        } catch (restoreError) {
          throw new AggregateError(
            [error, restoreError],
            `Could not restore the previous mod. Recover it from ${previous}`
          );
        }
      }
      throw error;
    }
    return { modsDir, targetDir, filesCopied };
  } finally {
    if (!keepBackup) {
      try {
        fs.rmSync(stage, { recursive: true, force: true });
      } catch (error) {
        // Cleanup must not turn a committed install into a failed Save.
        console.warn(`Could not remove the mod staging directory ${stage}`, error);
      }
    }
  }
}
