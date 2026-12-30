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

function readDigest(path: string, expected: string, buffer: Buffer) {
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
    const hash = createHash("sha256");
    let total = 0n;
    while (total < size) {
      const count = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (!count) throw new Error("Incomplete installation read.");
      total += BigInt(count);
      hash.update(buffer.subarray(0, count));
    }
    checkFile();
    return hash.digest("hex");
  } finally {
    fs.closeSync(fd);
  }
}

/** Keep parent revisions to detect a claim or replacement between observations. */
export function observeDestination(mods: { path: string; dev: bigint; ino: bigint }, lock: string) {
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
    if (fs.lstatSync(lock, { throwIfNoEntry: false })) throw new Error("Installation busy.");
  }
  checkDestination();
  return { checkDestination, parentRevision, rootRevision };
}

/** Observe only the selected mod. No directory is created, even when absent. */
export function readInstalledTree(
  mods: { path: string; dev: bigint; ino: bigint },
  lock: string,
  modId: string
) {
  const { checkDestination, parentRevision, rootRevision } = observeDestination(mods, lock);
  const files: ModFile[] = [];
  const revisions: string[] = [];
  const buffer = Buffer.allocUnsafe(64 * 1024);
  function visit(path: string, relative: string, info: fs.BigIntStats) {
    if (!info.isDirectory() && (!info.isFile() || info.nlink !== 1n)) {
      throw new Error("Unsafe installation entry.");
    }
    const stamp = revision(info);
    checkPath(path, stamp);
    revisions.push(stamp);
    if (info.isDirectory()) {
      for (const name of fs.readdirSync(path).sort()) {
        const child = join(path, name);
        visit(
          child,
          relative ? `${relative}/${name}` : name,
          fs.lstatSync(child, { bigint: true })
        );
      }
    } else {
      files.push({ path: relative, sha256: readDigest(path, stamp, buffer) });
    }
    checkPath(path, stamp);
  }
  const target = join(mods.path, modId);
  const installed = fs.lstatSync(target, { bigint: true, throwIfNoEntry: false });
  if (installed) {
    if (!installed.isDirectory()) throw new Error("Expected a mod directory.");
    visit(target, "", installed);
  }
  checkDestination();
  return { files, revisions, parentRevision, rootRevision };
}
