import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { dirname, join } from "node:path";
import type { ModFile } from "@civ7/mod-install";

// Ignore access times. Replacing an entry with identical bytes still invalidates the read.
function revision(info: fs.BigIntStats) {
  return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(":");
}

function checkPath(path: string, expected: string) {
  if (
    revision(fs.lstatSync(path, { bigint: true })) !== expected ||
    fs.realpathSync.native(path) !== path
  ) {
    throw new Error("Installation path changed during comparison.");
  }
}

// Retain only the definitions used to interpret an inventory, from the very same reads.
function readDigest(path: string, expected: string, buffer: Buffer, capture = false) {
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
  const fd = fs.openSync(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  try {
    function checkFile() {
      const stat = fs.fstatSync(fd, { bigint: true });
      if (!stat.isFile() || stat.nlink !== 1n || revision(stat) !== expected) {
        throw new Error("Expected the same unlinked regular file.");
      }
      return stat.size;
    }
    const size = checkFile();
    if (capture && size > 8n * 1024n * 1024n) throw new Error("Oversized mod definition.");
    const bytes = capture ? Buffer.alloc(Number(size)) : undefined;
    const hash = createHash("sha256");
    let total = 0n;
    while (total < size) {
      const count = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (!count) throw new Error("Incomplete installation read.");
      bytes?.set(buffer.subarray(0, count), Number(total));
      total += BigInt(count);
      hash.update(buffer.subarray(0, count));
    }
    checkFile();
    return { sha256: hash.digest("hex"), bytes };
  } finally {
    fs.closeSync(fd);
  }
}

type Guard = string | (() => void);

/** Keep parent revisions to detect a claim or replacement between observations. */
export function observeDestination(mods: { path: string; dev: bigint; ino: bigint }, lock: Guard) {
  const parent = dirname(mods.path);
  const parentRevision = revision(fs.lstatSync(parent, { bigint: true }));
  const root = fs.lstatSync(mods.path, { bigint: true });
  if (!root.isDirectory() || root.dev !== mods.dev || root.ino !== mods.ino) {
    throw new Error("The selected Mods directory changed.");
  }
  const rootRevision = revision(root);
  function checkDestination() {
    checkPath(parent, parentRevision);
    checkPath(mods.path, rootRevision);
    fs.accessSync(mods.path, fs.constants.R_OK | fs.constants.X_OK);
    if (typeof lock === "function") lock();
    else if (fs.lstatSync(lock, { throwIfNoEntry: false })) throw new Error("Installation busy.");
  }
  checkDestination();
  return { checkDestination, parentRevision, rootRevision };
}

/** Observe only the selected mod. No directory is created, even when absent. */
export function readInstalledTree(
  mods: { path: string; dev: bigint; ino: bigint },
  lock: Guard,
  folder: string,
  definitions?: Map<string, Buffer>
) {
  const { checkDestination, parentRevision, rootRevision } = observeDestination(mods, lock);
  const files: ModFile[] = [];
  let emptyDirectory = false;
  const revisions: { path: string; dev: bigint; ino: bigint; stamp: string }[] = [];
  const buffer = Buffer.allocUnsafe(64 * 1024);
  function visit(path: string, relative: string, info: fs.BigIntStats) {
    if (!info.isDirectory() && (!info.isFile() || info.nlink !== 1n)) {
      throw new Error("Unsafe installation entry.");
    }
    const stamp = revision(info);
    checkPath(path, stamp);
    revisions.push({ path: relative, dev: info.dev, ino: info.ino, stamp });
    if (info.isDirectory()) {
      const children = fs.readdirSync(path).sort();
      if (!children.length) emptyDirectory = true;
      for (const name of children) {
        const child = join(path, name);
        visit(
          child,
          relative ? `${relative}/${name}` : name,
          fs.lstatSync(child, { bigint: true })
        );
      }
    } else {
      const capture = definitions !== undefined && /\.(modinfo|xml)$/i.test(relative);
      const { sha256, bytes } = readDigest(path, stamp, buffer, capture);
      if (bytes) definitions?.set(relative, bytes);
      files.push({ path: relative, sha256 });
    }
    checkPath(path, stamp);
  }
  const target = join(mods.path, folder);
  const installed = fs.lstatSync(target, { bigint: true, throwIfNoEntry: false });
  if (installed) {
    if (!installed.isDirectory()) throw new Error("Expected a mod directory.");
    visit(target, "", installed);
  }
  checkDestination();
  return { files, revisions, parentRevision, rootRevision, emptyDirectory };
}

/** Compare manifest identities, never infer one from a directory or manifest filename.
 * Only the selected immediate mod directory supplies payloads. */
export function findInstalledMod(root: string, modId: string, identify: (xml: string) => string) {
  const buffer = Buffer.allocUnsafe(64 * 1024);
  let found: { folder: string; manifest: string; sha256: string } | undefined;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) throw new Error("Ambiguous linked mod directory.");
    if (!entry.isDirectory()) continue;
    const directory = join(root, entry.name);
    const stamp = revision(fs.lstatSync(directory, { bigint: true }));
    checkPath(directory, stamp);
    const manifests = fs.readdirSync(directory).filter((name) => /\.modinfo$/i.test(name));
    for (const manifest of manifests) {
      const path = join(directory, manifest);
      const stat = fs.lstatSync(path, { bigint: true });
      if (!stat.isFile() || stat.nlink !== 1n) throw new Error("Unsafe mod manifest.");
      const expected = revision(stat);
      checkPath(path, expected);
      const { sha256, bytes } = readDigest(path, expected, buffer, true);
      checkPath(path, expected);
      const id = identify(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      if (id !== modId) continue;
      if (found || manifests.length !== 1) throw new Error("Ambiguous installed mod.");
      found = { folder: entry.name, manifest, sha256 };
    }
    checkPath(directory, stamp);
  }
  return found;
}
