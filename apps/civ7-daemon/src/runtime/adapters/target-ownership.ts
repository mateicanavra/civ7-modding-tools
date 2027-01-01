import { lstatSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { OperationsAdapters } from "@civ7/operations/client";
import { type Installation, tryAcquireInstallation } from "@civ7/plugin-mods";

import { readInstalledMap } from "./maps/installed-map.js";

type TargetOwnership = OperationsAdapters["ownership"];
type Writer = Extract<Awaited<ReturnType<TargetOwnership["tryAcquire"]>>, { acquired: true }>;
type InstallationLease = NonNullable<ReturnType<NonNullable<Writer["tryBindInstallation"]>>>;
export type MapRealization = InstallationLease["realization"];

/** An absent or inaccessible installation disables file work until the host is reconfigured. */
export function selectInstallation(directory?: string) {
  if (directory === undefined) return undefined;
  if (!isAbsolute(directory)) throw new Error("Expected an absolute Mods path.");
  try {
    const path = realpathSync.native(directory);
    const entry = lstatSync(path, { bigint: true });
    if (entry.isDirectory()) return { directory, path, dev: entry.dev, ino: entry.ino };
  } catch {
    // Game control and recovery remain available without any Mods directory.
  }
  return undefined;
}

/** A dedicated transaction excludes other compositions without locking receipt reads.
 * Closing the handle or exiting the process releases the lock. Never unlink the file. */
function tryClaimWriter(root: string) {
  const directory = join(root, "writer");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const folder = lstatSync(directory);
  if (!folder.isDirectory() || (folder.mode & 0o077) !== 0)
    throw new Error("Expected a private writer directory.");
  const file = join(directory, "writer.sqlite");
  try {
    writeFileSync(file, "", { flag: "wx", mode: 0o600 });
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code !== "EEXIST") throw cause;
  }
  const info = lstatSync(file);
  if (!info.isFile() || info.nlink !== 1 || (info.mode & 0o077) !== 0)
    throw new Error("Expected a private writer file.");
  const db = new DatabaseSync(file);
  try {
    db.exec("PRAGMA busy_timeout = 0");
    db.exec("BEGIN IMMEDIATE");
    return db;
  } catch (cause) {
    db.close();
    const error = cause as { errcode?: number; code?: string };
    if (error.errcode === 5 || error.code === "SQLITE_BUSY") return null;
    throw cause;
  }
}

/** Operations rechecks history under the account writer before claiming any installation. */
export function createTargetOwnership(
  coordinationRoot: string,
  mods: ReturnType<typeof selectInstallation>,
  bind: (installation: Installation) => MapRealization
): TargetOwnership {
  if (!isAbsolute(coordinationRoot)) throw new Error("Expected an absolute coordination root.");
  return {
    async tryAcquire(target, key) {
      const mapWrite =
        key.kind === "save-deploy" || key.kind === "run-in-game" || key.kind === "start";
      if (mapWrite && target.installation !== mods?.path)
        throw new Error("The requested installation does not match this daemon.");
      const writer = tryClaimWriter(coordinationRoot);
      if (!writer) return { acquired: false };
      let released = false;
      let attempted = false;
      function tryBindInstallation(): InstallationLease | null {
        if (released || attempted || !mods) throw new Error("Installation unavailable.");
        attempted = true;
        const installation = tryAcquireInstallation(mods.directory, { requireExisting: mods });
        if (!installation) return null;
        try {
          return {
            realization: bind(installation),
            readInstalledMap: (selection) => readInstalledMap(mods, selection, installation),
            async release() {
              installation.release();
            },
          };
        } catch (error) {
          installation.release();
          throw error;
        }
      }
      return {
        acquired: true,
        tryBindInstallation: mapWrite ? tryBindInstallation : null,
        async release() {
          if (released) return;
          released = true;
          writer.close();
        },
      };
    },
  };
}
