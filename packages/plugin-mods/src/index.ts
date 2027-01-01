import { createHash, randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { isPromise } from "node:util/types";
import { type ModFile, planModInstallation } from "@civ7/mod-install";
import { copyDirectoryRecursive, ensureDirectory } from "@civ7/plugin-files";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { findInstalledMod, observeDestination, readInstalledTree } from "./installed-tree.js";
import { type StagedModSelection, stagedModInput } from "./staged-mod.js";

export { plannedInventory, readVerifiedMod, stageMod } from "./staged-mod.js";

/**
 * Information about the OS-specific Civilization VII Mods directory
 * (the in-game install location, not the monorepo 'mods/' folder).
 */
export interface ModsDirInfo {
  platform: NodeJS.Platform;
  modsDir: string;
}

/** Preserve an explicit destination for physical path checks, or use the supplied profile. */
export function resolveModsDir({
  platform,
  override,
  home,
  userProfile,
}: {
  platform: NodeJS.Platform;
  override?: string;
  home?: string;
  userProfile?: string;
}): ModsDirInfo {
  if (override !== undefined) {
    const paths = platform === "win32" ? path.win32 : path.posix;
    if (
      !paths.isAbsolute(override) ||
      (platform === "win32" && paths.parse(override).root.length === 1)
    ) {
      throw new Error("CIV7_MODS_DIR must be an absolute path to the intended Mods directory.");
    }
    return { platform, modsDir: override };
  }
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

type GeneratedInput = Readonly<{
  modId: string;
  files: GeneratedFilePlan["files"];
  /**
   * Synchronously reread the owner's inputs once after staging. Throw on drift.
   * The installation claim cannot exclude external edits after this last read.
   */
  assertFresh?: () => undefined;
}>;

type DirectoryInput = Omit<DeployOptions, "modsDir"> & Pick<GeneratedInput, "assertFresh">;
type Registration = Pick<GeneratedInput, "modId" | "files"> & { readonly scriptPath: string };

export interface Installation {
  /** Check the installed companion under this claim. Only the script contents may differ. */
  matchesRegistration(input: Registration): boolean;
  /** Confirm the original claim and Mods destination after an asynchronous readback. */
  assertOwned(): void;
  deploy(options: DirectoryInput): DeployResult;
  /** Replace one whole mod from its complete generated files under this claim. */
  deployFiles(options: GeneratedInput): DeployResult;
  release(): void;
}

function sameDirectory(directory: string, expected: fs.BigIntStats): boolean {
  const current = fs.lstatSync(directory, { bigint: true, throwIfNoEntry: false });
  return !!current?.isDirectory() && current.dev === expected.dev && current.ino === expected.ino;
}

type ExistingDirectory = Readonly<{ path: string; dev: bigint; ino: bigint }>;
type InstallationBinding = ExistingDirectory & { readonly directory: string };

function checkBinding({ directory, path: mods }: InstallationBinding) {
  if (!path.isAbsolute(directory) || resolveDestination(directory) !== mods) {
    throw new Error("The selected Mods path changed.");
  }
}

function installationLock(mods: string, identity: Pick<ExistingDirectory, "dev" | "ino">) {
  return path.join(path.dirname(mods), `.civ7-install-${identity.dev}-${identity.ino}.lock`);
}

function checkFreshness(assertFresh: () => undefined) {
  const result: unknown = assertFresh();
  if (result !== undefined) {
    if (isPromise(result)) void result.catch(() => undefined);
    throw new TypeError("assertFresh must synchronously return undefined.");
  }
}

/** Call the returned check after reading the source, even when the source appears changed.
 * A writer may have rolled back and released its claim during that read. */
export function observeIdleInstallation(binding: InstallationBinding): () => void {
  const selected = { ...binding };
  checkBinding(selected);
  const { checkDestination } = observeDestination(
    selected,
    installationLock(selected.path, selected)
  );
  function recheck() {
    checkBinding(selected);
    checkDestination();
  }
  recheck();
  return recheck;
}

/** Compare the complete generated mod at the host's original destination without claiming it.
 * A stable absence differs. Observed contention or drift invalidates either answer. */
export function compareInstalledFiles(
  binding: InstallationBinding,
  input: Required<GeneratedInput>
): "matches" | "differs" | "unavailable" {
  try {
    const selected = { ...binding };
    const { assertFresh } = input;
    const { plan } = generatedInput(input);
    const lock = installationLock(selected.path, selected);
    checkBinding(selected);
    const before = readInstalledTree(selected, lock, plan.modId);
    const matches = plan.matches(before.files);
    checkFreshness(assertFresh);
    checkBinding(selected);
    const after = readInstalledTree(selected, lock, plan.modId);
    checkBinding(selected);
    if (!isDeepStrictEqual(before, after)) return "unavailable";
    return matches ? "matches" : "differs";
  } catch {
    return "unavailable";
  }
}

// Keep the binding on the provider side. A caller-supplied assertOwned method is not a claim.
const heldInstallations = new WeakMap<Installation, (target: ExistingDirectory) => void>();

/** Read one local mod without installing, assuming the provider's claim or observing idle.
 * The parser supplies the manifest's root ID. A second observation checks the complete
 * inventory and directory revisions before the bytes are handed back. */
export function readInstalledMod(
  binding: InstallationBinding,
  modId: string,
  identify: (xml: string) => string,
  claim?: Installation
) {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(modId)) return null;
    const selected = { ...binding };
    const owned = claim === undefined ? undefined : heldInstallations.get(claim);
    if (claim !== undefined && !owned) return null;
    const guard = owned ? () => owned(selected) : installationLock(selected.path, selected);
    checkBinding(selected);
    const { checkDestination } = observeDestination(selected, guard);
    function observe(definitions?: Map<string, Buffer>) {
      checkBinding(selected);
      checkDestination();
      const owner = findInstalledMod(selected.path, modId, identify);
      if (!owner) return null;
      const tree = readInstalledTree(selected, guard, owner.folder, definitions);
      checkBinding(selected);
      checkDestination();
      const manifests = tree.files.filter((f) => /\.modinfo$/i.test(f.path));
      if (
        manifests.length !== 1 ||
        manifests[0].path !== owner.manifest ||
        manifests[0].sha256 !== owner.sha256
      )
        return null;
      return { owner, tree };
    }
    const definitions = new Map<string, Buffer>();
    const first = observe(definitions);
    if (!first || !isDeepStrictEqual(first, observe())) return null;
    const { files } = first.tree;
    planModInstallation({ modId, files });
    return { manifest: first.owner.manifest, files, definitions };
  } catch {
    return null;
  }
}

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
  const lock = installationLock(mods, identity);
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
    verifyRead(target: ExistingDirectory) {
      if (
        deploying ||
        target.path !== mods ||
        target.dev !== identity.dev ||
        target.ino !== identity.ino
      )
        throw new Error("Expected a claim for the selected installation.");
      verifyDestination();
    },
    matchesRegistration({ modId, files, scriptPath }: Registration) {
      try {
        const { plan, snapshot } = generatedInput({ modId, files });
        const script = snapshot.find(({ path }) => path === scriptPath);
        if (!script?.bytes.length || !scriptPath.endsWith(".js") || snapshot.length < 2)
          return false;
        const selected = { path: mods, dev: identity.dev, ino: identity.ino };
        const observe = () => readInstalledTree(selected, verifyDestination, plan.modId);
        const before = observe();
        const previous = before.files.find(({ path }) => path === scriptPath);
        if (
          !previous ||
          before.emptyDirectory ||
          previous.sha256 === createHash("sha256").digest("hex")
        )
          return false;
        const sha256 = createHash("sha256").update(script.bytes).digest("hex");
        const projected = before.files.map((file) =>
          file.path === scriptPath ? { path: scriptPath, sha256 } : file
        );
        return plan.matches(projected) && isDeepStrictEqual(before, observe());
      } catch {
        return false;
      }
    },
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
  const installation: Installation = {
    assertOwned: claim.assertOwned,
    matchesRegistration: claim.matchesRegistration,
    deploy: (options) =>
      claim.deploy(() => prepareDeployment(directoryInput(options), modsDir, mods)),
    deployFiles: (options) =>
      claim.deploy(() => prepareDeployment(generatedInput(options), modsDir, mods)),
    release: claim.release,
  };
  heldInstallations.set(installation, claim.verifyRead);
  return installation;
}

/** Bind a separate install command to the requested build, then use ordinary replacement. */
export function installStagedMod(options: {
  inputDir: string;
  modsDir: string;
  selection: StagedModSelection;
}): DeployResult {
  return deployMod({
    modsDir: options.modsDir,
    ...stagedModInput(options.inputDir, options.selection),
  });
}

/** Standalone installs acquire the same claim, but only after read-only path checks. */
export function deployMod(options: DeployOptions): DeployResult {
  const { modsDir } = options;
  const mods = resolveDestination(modsDir);
  const prepared = prepareDeployment(directoryInput(options), modsDir, mods);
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

function directoryInput(options: DirectoryInput) {
  const { inputDir, modId, expectedFiles } = options;
  if (!inputDir || !fs.lstatSync(inputDir, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`Expected a mod input directory: ${inputDir}`);
  }
  const source = fs.realpathSync.native(inputDir);
  const plan = planModInstallation({ modId, files: expectedFiles ?? inventory(source, false) });
  return { inputDir, source, plan, assertFresh: options.assertFresh };
}

function generatedInput({ modId, files, assertFresh }: GeneratedInput) {
  // Admit exactly the bytes we will write, including a private copy of mutable views.
  const snapshot = Array.from(files, ({ relativePath, content }) => ({
    path: relativePath,
    bytes: typeof content === "string" ? Buffer.from(content, "utf8") : Buffer.from(content),
  }));
  const plan = planModInstallation({
    modId,
    files: snapshot.map(({ path, bytes }) => ({
      path,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    })),
  });
  return { snapshot, plan, assertFresh };
}

function prepareDeployment(
  input: ReturnType<typeof directoryInput> | ReturnType<typeof generatedInput>,
  modsDir: string,
  mods: string
) {
  const { plan } = input;
  const targetDir = path.join(modsDir, plan.modId);
  const candidate = path.join(mods, plan.modId);
  const existing = fs.lstatSync(candidate, { throwIfNoEntry: false });
  if (existing && !existing.isDirectory()) {
    throw new Error(`Expected a mod directory at ${targetDir}`);
  }
  const target = existing ? fs.realpathSync.native(candidate) : candidate;
  if ("source" in input && (contains(input.source, target) || contains(target, input.source))) {
    throw new Error("Mod input and deployment paths must not overlap.");
  }
  return { input, modsDir, mods, targetDir, target, existing };
}

function writeGeneratedFiles(
  incoming: string,
  files: ReturnType<typeof generatedInput>["snapshot"]
) {
  fs.mkdirSync(incoming);
  const created = new Set<string>();
  for (const file of files) {
    // Only reuse directories we created. Never follow a substituted parent or overwrite an alias.
    if (!fs.lstatSync(incoming).isDirectory()) throw new Error("Mod staging root changed.");
    let parent = incoming;
    for (const part of file.path.split("/").slice(0, -1)) {
      parent = path.join(parent, part);
      if (!created.has(parent)) {
        fs.mkdirSync(parent);
        created.add(parent);
      }
      if (!fs.lstatSync(parent).isDirectory()) throw new Error("Mod staging directory changed.");
    }
    fs.writeFileSync(path.join(incoming, file.path), file.bytes, { flag: "wx" });
  }
}

function replaceMod(
  prepared: ReturnType<typeof prepareDeployment>,
  verifyDestination: (action?: "promote" | "restore") => void
): DeployResult {
  const { input, modsDir, mods, targetDir, target, existing } = prepared;
  const { plan } = input;
  // Never expose a partial copy (or a second active .modinfo) under Mods.
  const stage = fs.mkdtempSync(path.join(path.dirname(mods), `.civ7-${plan.modId}-`));
  const incoming = path.join(stage, "incoming");
  const previous = path.join(stage, "previous");
  let keepBackup = false;
  try {
    if ("snapshot" in input) {
      writeGeneratedFiles(incoming, input.snapshot);
    } else {
      const copy = copyDirectoryRecursive(input.source, incoming, {
        filter: (_, entry) => entry.isFile(),
      });
      if (copy.errors || copy.skippedEntries || !copy.copiedFiles) {
        throw new Error(
          `Incomplete mod copy: ${copy.errors} errors, ${copy.skippedEntries} skipped, ${copy.copiedFiles} copied.`
        );
      }
    }
    // Individual writes cannot prove the final staged tree.
    const { filesCopied } = plan.verifyStaged(inventory(incoming, true));
    if (input.assertFresh !== undefined) {
      verifyDestination();
      // Invoke unbound so the owner receives neither the snapshot nor the plan.
      checkFreshness(input.assertFresh);
      if ("source" in input) plan.verifyStaged(inventory(input.source, true));
      // The first inventory predates the owner's read. Verify the bytes we will promote.
      plan.verifyStaged(inventory(incoming, true));
    }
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
      if (
        "source" in input &&
        (!fs.existsSync(input.inputDir) || fs.realpathSync.native(input.inputDir) !== input.source)
      ) {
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
