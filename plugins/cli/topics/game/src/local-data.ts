import type { DirectoryEntry, ReadFiles } from "@civ7/filesystem";
import { Effect, type Layer, Path } from "effect";

/** Metadata for a discovered Civ7 save or log, with paths anchored to the inspected data root. */
export type LocalFileEntry = Readonly<{
  path: string;
  relativePath: string;
  sizeBytes: number;
  mtimeMs: number;
  mtime: string;
}>;

/**
 * A discovered SQLite database and the optional result of its schema probe.
 * Probe failures remain inventory data so a missing or broken `sqlite3` executable does not hide the file.
 */
export type LocalDatabaseEntry = LocalFileEntry &
  Readonly<{
    kind: "sqlite";
    tableCount?: number;
    tableCountError?: string;
  }>;

/**
 * Snapshot returned by the local-data inspection command.
 * The authority labels keep filesystem evidence distinct from live turn legality reported by direct control.
 */
export type Civ7LocalDataInventory = Readonly<{
  appSupportDir: string;
  exists: boolean;
  sqlite3Path: string | null;
  databases: ReadonlyArray<LocalDatabaseEntry>;
  saves: ReadonlyArray<LocalFileEntry>;
  logs: ReadonlyArray<LocalFileEntry>;
  authority: Readonly<{
    play: string;
    localData: string;
    warning: string;
  }>;
}>;

export interface LocalDataHost {
  readonly paths: Layer.Layer<Path.Path>;
  defaultRootSegments(): readonly string[];
  findSqlite3Path(): string | null;
  readTableCount(
    executable: string,
    file: string
  ): { tableCount: number } | { tableCountError: string };
}

type InventoryOptions = {
  includeTableCounts: boolean;
  maxSaves: number;
  maxLogs: number;
};

export function inspectCiv7LocalData(
  files: ReadFiles,
  host: LocalDataHost,
  appSupportDir: string,
  options: InventoryOptions
) {
  return Effect.gen(function* () {
    const path = yield* Path.Path;
    const entries = yield* files.list(appSupportDir);
    const sqlite3Path = options.includeTableCounts ? host.findSqlite3Path() : null;
    const databases: LocalDatabaseEntry[] = [];
    const saves: LocalFileEntry[] = [];
    const logs: LocalFileEntry[] = [];
    if (entries) {
      for (const file of yield* collectFiles(
        files,
        appSupportDir,
        appSupportDir,
        isSqliteFile,
        3,
        entries
      )) {
        const { nativePath, ...base } = file;
        const count =
          sqlite3Path && nativePath === base.path
            ? host.readTableCount(sqlite3Path, nativePath)
            : { tableCountError: "sqlite3 unavailable" };
        databases.push({ ...base, kind: "sqlite", ...count });
      }
      databases.sort(compareByRelativePath);
      const newest = (filesFound: readonly ObservedFile[], limit: number) =>
        filesFound
          .map(({ nativePath: _, ...entry }) => entry)
          .sort(compareNewestFirst)
          .slice(0, limit);
      saves.push(
        ...newest(
          yield* collectFiles(
            files,
            appSupportDir,
            path.join(appSupportDir, "Saves"),
            (file) => file.endsWith(".Civ7Save"),
            6
          ),
          options.maxSaves
        )
      );
      logs.push(
        ...newest(
          yield* collectFiles(
            files,
            appSupportDir,
            path.join(appSupportDir, "Logs"),
            (file) => /\.(?:log|csv|txt)$/i.test(file),
            2
          ),
          options.maxLogs
        )
      );
    }
    return {
      appSupportDir,
      exists: entries !== null,
      sqlite3Path,
      databases,
      saves,
      logs,
      authority: authorityLabels(),
    } satisfies Civ7LocalDataInventory;
  });
}

type ObservedFile = LocalFileEntry & { nativePath?: string };

function collectFiles(
  files: ReadFiles,
  root: string,
  start: string,
  matches: (name: string) => boolean,
  maxDepth: number,
  initial?: readonly DirectoryEntry[]
) {
  return Effect.gen(function* () {
    const path = yield* Path.Path;
    const results: ObservedFile[] = [];
    const pending = [{ directory: start, depth: 0 }];
    while (pending.length) {
      const item = pending.pop();
      if (!item) break;
      const { directory, depth } = item;
      const entries = depth === 0 && initial ? initial : yield* files.list(directory);
      for (const entry of entries ?? []) {
        const file = path.join(directory, entry.name);
        if (entry.kind === "directory") {
          if (depth < maxDepth) pending.push({ directory: file, depth: depth + 1 });
        } else if (matches(entry.name)) {
          const info = yield* files.metadata(file);
          if (info)
            results.push({
              ...info,
              path: file,
              relativePath: path.relative(root, file),
              mtime: new Date(info.mtimeMs).toISOString(),
            });
        }
      }
    }
    return results;
  });
}

function isSqliteFile(file: string): boolean {
  return /\.(?:sqlite|sqlite3|db)$/i.test(file);
}

function compareByRelativePath(a: LocalFileEntry, b: LocalFileEntry): number {
  return a.relativePath.localeCompare(b.relativePath);
}

function compareNewestFirst(a: LocalFileEntry, b: LocalFileEntry): number {
  return b.mtimeMs - a.mtimeMs || a.relativePath.localeCompare(b.relativePath);
}

function authorityLabels(): Civ7LocalDataInventory["authority"] {
  return {
    play: "live authority for blockers, ready entities, validators, sends, and postconditions",
    localData:
      "static and forensic authority for catalogs, localization, mod inventory, saves, and logs",
    warning: "local SQLite existence does not prove current turn legality or freshness",
  };
}
