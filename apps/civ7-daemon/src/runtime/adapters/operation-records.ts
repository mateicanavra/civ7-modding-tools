import { randomUUID } from "node:crypto";
import { chmodSync, linkSync, lstatSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { OperationsAdapters } from "@civ7/operations/client";

type OperationRecords = OperationsAdapters["records"];
type StoredOperation = Parameters<OperationRecords["write"]>[0];

/** Old receipts need explicit reconciliation. An empty new store cannot authorize a replay. */
export async function assertNoPriorOperations(workspaceRoot: string): Promise<void> {
  if (!isAbsolute(workspaceRoot)) throw new Error("Expected an absolute run workspace.");
  const root = await lstat(workspaceRoot).catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return null;
    throw cause;
  });
  if (!root) return;
  if (!root.isDirectory()) throw new Error("Cannot inspect a redirected run workspace.");
  const entries = await readdir(workspaceRoot, { withFileTypes: true }).catch(
    (cause: NodeJS.ErrnoException) => {
      if (cause.code === "ENOENT") return [];
      throw cause;
    }
  );
  for (const entry of entries) {
    if (entry.isSymbolicLink()) throw new Error("Cannot inspect a redirected run workspace.");
    if (!entry.isDirectory()) continue;
    const files = await readdir(join(workspaceRoot, entry.name));
    if (
      files.some(
        (f) => f.startsWith("operation-record.json") || f.startsWith("runtime-ownership-lease.")
      )
    ) {
      throw new Error(
        "Prior operation evidence requires reconciliation before starting the daemon."
      );
    }
  }
}

const fileName = "operations.sqlite";
function openRecords(directory: string) {
  mkdirSync(directory, { mode: 0o700, recursive: true });
  const folder = lstatSync(directory);
  if (!folder.isDirectory() || (folder.mode & 0o077) !== 0)
    throw new Error("Expected a private operation directory.");
  const file = join(directory, fileName);
  const names = readdirSync(directory);
  if (
    names.some(
      (name) => name !== fileName && name !== fileName + "-journal" && !name.startsWith(".initial-")
    )
  ) {
    throw new Error("Unexpected prior operation storage.");
  }
  if (!names.includes(fileName)) {
    if (names.includes(fileName + "-journal")) throw new Error("Missing operation database.");
    // Expose only a complete database. A competing initializer wins without replacement.
    const staging = join(directory, ".initial-" + randomUUID());
    const initial = new DatabaseSync(staging);
    try {
      try {
        initial.exec(
          "CREATE TABLE operations (kind TEXT NOT NULL, requestId TEXT NOT NULL, revision TEXT NOT NULL, content TEXT NOT NULL, PRIMARY KEY(kind,requestId)) STRICT"
        );
      } finally {
        initial.close();
      }
      chmodSync(staging, 0o600);
      try {
        linkSync(staging, file);
      } catch (cause) {
        if ((cause as NodeJS.ErrnoException).code !== "EEXIST") throw cause;
      }
    } finally {
      unlinkSync(staging);
    }
  }
  const info = lstatSync(file);
  if (!info.isFile() || !info.size || (info.mode & 0o077) !== 0)
    throw new Error("Invalid operation database.");
  return new DatabaseSync(file);
}

function decode(row: Record<string, unknown>): StoredOperation {
  const { kind, requestId, revision, content } = row;
  if (
    (kind !== "run-in-game" &&
      kind !== "save-deploy" &&
      kind !== "autoplay" &&
      kind !== "exit" &&
      kind !== "restart" &&
      kind !== "begin" &&
      kind !== "returnToMenu" &&
      kind !== "start" &&
      kind !== "mod-deploy") ||
    typeof requestId !== "string" ||
    !requestId ||
    typeof revision !== "string" ||
    !revision ||
    typeof content !== "string"
  )
    throw new Error("Invalid stored operation.");
  JSON.parse(content);
  return { key: { kind, requestId }, revision, content };
}

/** A single SQL statement makes the expected revision and write indivisible across daemons. */
export function createOperationRecords(directory: string): OperationRecords {
  if (!isAbsolute(directory)) throw new Error("Expected an absolute operation directory.");
  function run<T>(use: (database: DatabaseSync) => T): T {
    const database = openRecords(directory);
    try {
      database.exec("PRAGMA busy_timeout = 2000");
      return use(database);
    } finally {
      database.close();
    }
  }
  return {
    async read({ kind, requestId }) {
      return run((db) => {
        const row = db
          .prepare("SELECT * FROM operations WHERE kind=? AND requestId=?")
          .get(kind, requestId);
        return row ? decode(row) : null;
      });
    },
    async list() {
      return run((db) =>
        db.prepare("SELECT * FROM operations ORDER BY kind,requestId").all().map(decode)
      );
    },
    async write({ key: { kind, requestId }, revision, content }, expected) {
      decode({ kind, requestId, revision, content });
      if (expected === revision) throw new Error("A replacement needs a fresh revision.");
      return run((db) => {
        const result =
          expected === null
            ? db
                .prepare(
                  "INSERT INTO operations VALUES(?,?,?,?) ON CONFLICT(kind,requestId) DO NOTHING"
                )
                .run(kind, requestId, revision, content)
            : db
                .prepare(
                  "UPDATE operations SET revision=?,content=? WHERE kind=? AND requestId=? AND revision=?"
                )
                .run(revision, content, kind, requestId, expected);
        return result.changes === 1;
      });
    },
    async remove({ kind, requestId }, expected) {
      return run(
        (db) =>
          db
            .prepare("DELETE FROM operations WHERE kind=? AND requestId=? AND revision=?")
            .run(kind, requestId, expected).changes === 1
      );
    },
  };
}
