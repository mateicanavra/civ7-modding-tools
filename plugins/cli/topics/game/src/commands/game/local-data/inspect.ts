import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags } from "@oclif/core";
import { Effect, Path } from "effect";
import {
  type Civ7LocalDataInventory,
  inspectCiv7LocalData,
  type LocalDatabaseEntry,
  type LocalDataHost,
  type LocalFileEntry,
} from "../../../local-data.js";
import { type Generation, inspectMapGeneration } from "../../../map-generation.js";
import { localFiles } from "../../../services.js";

export default function localData(host: LocalDataHost) {
  return createOclifCommand({
    id: "game:local-data:inspect",
    summary: "Inspect local Civ7 disk evidence",
    description:
      "Inventories local Civ7 SQLite, save, and log files for read-only enrichment and forensic use. This does not replace live observations.",
    examples: [
      "<%= config.bin %> game local-data inspect --json",
      "<%= config.bin %> game local-data inspect --map-generation --json",
      "<%= config.bin %> game local-data inspect --no-table-counts",
      '<%= config.bin %> game local-data inspect --app-support-dir "/path/to/Civilization VII"',
    ],
    args: {},
    flags: {
      "map-generation": Flags.boolean({
        description:
          "Read only the last logged map selection and its generation evidence, not live game state",
        exclusive: ["table-counts", "max-logs", "max-saves"],
      }),
      "app-support-dir": Flags.string({
        description: "Civilization VII application-support directory to inspect",
      }),
      "table-counts": Flags.boolean({
        description: "Run read-only sqlite3 table-count probes for discovered databases",
        default: true,
        allowNo: true,
      }),
      "max-saves": Flags.integer({
        description: "Maximum save files to include",
        default: 20,
      }),
      "max-logs": Flags.integer({
        description: "Maximum log files to include",
        default: 20,
      }),
      json: Flags.boolean({
        description: "Emit machine-readable JSON",
        default: false,
      }),
    },
    effect: ({ resources, flags }) =>
      Effect.gen(function* () {
        const files = resources.get(localFiles);
        const path = yield* Path.Path;
        const requested = flags["app-support-dir"];
        const root =
          requested === undefined
            ? path.resolve(...host.defaultRootSegments())
            : path.resolve(requested);
        if (flags["map-generation"]) {
          return { ok: true, generation: yield* inspectMapGeneration(files, root) } as const;
        }
        return {
          ok: true,
          inventory: yield* inspectCiv7LocalData(files, host, root, {
            includeTableCounts: flags["table-counts"],
            maxSaves: flags["max-saves"],
            maxLogs: flags["max-logs"],
          }),
        } as const;
      }).pipe(Effect.provide(host.paths)),
    present(result, cli, { flags }) {
      const log = (line: string) => cli.log(line);
      if (flags.json) log(JSON.stringify(result));
      else if (result.inventory) logInventory(log, result.inventory);
      else logGeneration(log, result.generation);
    },
  });
}

function logGeneration(log: (line: string) => void, attempt: Generation) {
  if (!attempt) return log("No unambiguous map selection in the recent logs.");
  const { selectedAt, script, summary, scriptError, missingStarts } = attempt;
  log(`Logged selection at ${selectedAt}: ${script} (not live state)`);
  if (scriptError) log(scriptError);
  if (summary) {
    log(
      `${summary.id}: ${summary.width}x${summary.height}, map seed ${summary.mapSeed}, starts ${summary.starts}`
    );
    log(
      `Land/water differences: ${summary.landWaterDifferences}; cover mismatches: ${summary.coverReadbackMismatches}`
    );
  } else log("No unambiguous MapGen completion record in this window.");
  log(
    `Players logged without starts: ${missingStarts?.join(", ") || (missingStarts ? "none reported" : "unknown")}`
  );
}

function logInventory(log: (message: string) => void, inventory: Civ7LocalDataInventory): void {
  log(`Civ7 local data: ${inventory.appSupportDir} (${inventory.exists ? "found" : "missing"})`);
  log(`Authority: ${inventory.authority.localData}`);
  log(`Warning: ${inventory.authority.warning}`);

  if (!inventory.exists) return;

  log("");
  log(`Databases (${inventory.databases.length})`);
  for (const database of inventory.databases) log(`- ${formatDatabase(database)}`);

  log("");
  log(`Saves (${inventory.saves.length})`);
  for (const save of inventory.saves) log(`- ${formatFile(save)}`);

  log("");
  log(`Logs (${inventory.logs.length})`);
  for (const item of inventory.logs) log(`- ${formatFile(item)}`);
}

function formatDatabase(database: LocalDatabaseEntry): string {
  const tableCount =
    database.tableCount !== undefined
      ? `; ${database.tableCount} tables`
      : database.tableCountError
        ? `; table count unavailable: ${database.tableCountError}`
        : "";
  return `${database.relativePath} (${formatBytes(database.sizeBytes)}; mtime ${database.mtime}${tableCount})`;
}

function formatFile(file: LocalFileEntry): string {
  return `${file.relativePath} (${formatBytes(file.sizeBytes)}; mtime ${file.mtime})`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}
