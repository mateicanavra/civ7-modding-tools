import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags, ux } from "@oclif/core";
import { Data, Effect } from "effect";
import {
  type Civ7LocalDataInventory,
  inspectCiv7LocalData,
  type LocalDatabaseEntry,
  type LocalFileEntry,
} from "../../../local-data.js";
import { inspectMapGeneration } from "../../../map-generation.js";

export class LocalDataInspectionFailure extends Data.TaggedError("LocalDataInspectionFailure")<{
  readonly cause: unknown;
  readonly message: string;
}> {}

export default createOclifCommand({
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
  effect: ({ flags }) =>
    Effect.try({
      try: () => {
        if (flags["map-generation"]) {
          const generation = inspectMapGeneration(flags["app-support-dir"]);
          if (flags.json) ux.stdout(JSON.stringify({ ok: true, generation }));
          else logGeneration(generation);
          return;
        }
        const inventory = inspectCiv7LocalData({
          appSupportDir: flags["app-support-dir"],
          includeTableCounts: flags["table-counts"],
          maxSaves: flags["max-saves"],
          maxLogs: flags["max-logs"],
        });

        if (flags.json) {
          ux.stdout(JSON.stringify({ ok: true, inventory }));
          return;
        }

        logInventory(ux.stdout, inventory);
      },
      catch: (cause) => {
        if (cause instanceof Error && "code" in cause) return cause;
        return new LocalDataInspectionFailure({
          cause,
          message: cause instanceof Error ? cause.message : "Could not inspect local Civ7 data.",
        });
      },
    }),
});

function logGeneration(attempt: ReturnType<typeof inspectMapGeneration>) {
  if (!attempt) return ux.stdout("No unambiguous map selection in the recent logs.");
  const { selectedAt, script, summary, scriptError, missingStarts } = attempt;
  ux.stdout(`Logged selection at ${selectedAt}: ${script} (not live state)`);
  if (scriptError) ux.stdout(scriptError);
  if (summary) {
    ux.stdout(
      `${summary.id}: ${summary.width}x${summary.height}, map seed ${summary.mapSeed}, starts ${summary.starts}`
    );
    ux.stdout(
      `Land/water differences: ${summary.landWaterDifferences}; cover mismatches: ${summary.coverReadbackMismatches}`
    );
  } else ux.stdout("No unambiguous MapGen completion record in this window.");
  ux.stdout(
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
