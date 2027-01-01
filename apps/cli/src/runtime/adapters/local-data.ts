import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

/** Resolve a root only for an admitted inspection. SQLite is an independent native probe. */
export const localDataHost = {
  root: (requested?: string) =>
    path.resolve(
      requested ?? path.join(os.homedir(), "Library", "Application Support", "Civilization VII")
    ),
  findSqlite3Path,
  readTableCount,
};

function readTableCount(
  sqlite3Path: string,
  file: string
): { tableCount: number } | { tableCountError: string } {
  const result = spawnSync(
    sqlite3Path,
    ["-readonly", file, "select count(*) from sqlite_master where type = 'table';"],
    { encoding: "utf8", timeout: 3_000 }
  );

  if (result.error) return { tableCountError: result.error.message };
  if (result.status !== 0)
    return { tableCountError: (result.stderr || "sqlite3 exited non-zero").trim() };

  const tableCount = Number.parseInt(result.stdout.trim(), 10);
  return Number.isFinite(tableCount)
    ? { tableCount }
    : { tableCountError: `unexpected sqlite3 output: ${result.stdout.trim()}` };
}

function findSqlite3Path(): string | null {
  const result = spawnSync("which", ["sqlite3"], { encoding: "utf8", timeout: 1_000 });
  if (result.status !== 0) return null;
  const sqlite3Path = result.stdout.trim();
  return sqlite3Path.length > 0 ? sqlite3Path : null;
}
