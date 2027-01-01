import { spawnSync } from "node:child_process";
import { Effect, FileSystem, Path } from "effect";
import { expect, test } from "vitest";
import { cliHome, runScoped } from "./support/fake-host.js";

const inspectLocalData = Effect.gen(function* () {
  const root = yield* cliHome();
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const binary = yield* path.fromFileUrl(new URL("../bin/run.js", import.meta.url));
  const cli = path.join(root, "linked civ7");
  yield* fs.symlink(binary, cli);
  const env = {
    PATH: process.env.PATH,
    HOME: root,
    TMPDIR: root,
    CIV7_TUNER_PORT: "invalid",
    CI: "1",
    NO_COLOR: "1",
    OCLIF_SKIP_NEW_VERSION_CHECK: "true",
  };

  function inspect(...args: string[]) {
    const result = spawnSync(
      cli,
      ["game", "local-data", "inspect", "--app-support-dir", ".", ...args],
      {
        cwd: root,
        env,
        encoding: "utf8",
        timeout: 15000,
      }
    );
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    return result.stdout;
  }

  const logs = path.join(root, "Logs");
  const saves = path.join(root, "Saves", "SinglePlayer");
  yield* fs.makeDirectory(logs);
  yield* fs.makeDirectory(saves, { recursive: true });
  yield* fs.writeFileString(path.join(saves, "AutoSave.Civ7Save"), "CIV7");
  const db = path.join(root, "gameplay-copy.sqlite");
  const sqlite = spawnSync("sqlite3", [db, "create table Things(id integer primary key);"], {
    cwd: root,
    env,
    encoding: "utf8",
    timeout: 15000,
  });
  if (sqlite.error) {
    expect(sqlite.error).toMatchObject({ code: "ENOENT" });
    yield* fs.writeFileString(db, "");
  } else expect(sqlite.status, sqlite.stderr).toBe(0);

  const selectedAt = "2026-12-31 19:00:00";
  const row = (event: string, at = selectedAt) => `[${at}] ${event}\r\n`;
  const summary = {
    id: "example",
    mapSeed: -7,
    width: 96,
    height: 60,
    starts: 10,
    landWaterDifferences: 0,
    coverReadbackMismatches: 1,
  };
  const modding = path.join(logs, "Modding.log");
  yield* fs.writeFileString(modding, "x".repeat(2 ** 20) + "\n" + row("Map Script: example.js"));
  yield* fs.writeFileString(
    path.join(logs, "Scripting.log"),
    row("Creating Context - MapGeneration") +
      row("[MapGen] generation complete " + JSON.stringify(summary)) +
      row("Destroying Context - MapGeneration")
  );
  yield* fs.writeFileString(
    path.join(logs, "GameCore.log"),
    row("Player 1 lacks a starting location")
  );

  const { inventory } = JSON.parse(inspect("--json"));
  expect(inventory.appSupportDir).toBe(root);
  expect(inventory.authority.play).toContain("live authority");
  expect(inventory.authority.warning).toContain("does not prove current turn legality");
  expect(inventory.databases).toMatchObject([
    {
      relativePath: "gameplay-copy.sqlite",
      ...(sqlite.error ? { tableCountError: "sqlite3 unavailable" } : { tableCount: 1 }),
    },
  ]);
  expect(inventory.saves).toMatchObject([
    { relativePath: path.join("Saves", "SinglePlayer", "AutoSave.Civ7Save") },
  ]);
  expect(inventory.logs).toHaveLength(3);
  const limited = JSON.parse(inspect("--no-table-counts", "--max-logs", "1", "--json")).inventory;
  expect(limited.logs).toHaveLength(1);
  expect(limited.sqlite3Path).toBeNull();
  expect(limited.databases[0]).not.toHaveProperty("tableCount");

  expect(JSON.parse(inspect("--map-generation", "--json"))).toEqual({
    ok: true,
    generation: {
      selectedAt,
      script: "example.js",
      summary,
      scriptError: null,
      missingStarts: [1],
    },
  });
  const plain = inspect("--map-generation");
  expect(plain).toContain("example.js (not live state)");
  expect(plain).toContain("map seed -7, starts 10");
  expect(plain).toContain("cover mismatches: 1");

  // Only the selection advances. The previous completion and missing start are still on disk.
  const next = "2026-12-31 19:00:01";
  yield* fs.writeFileString(modding, row("Map Script: second.js", next), { flag: "a" });
  expect(JSON.parse(inspect("--map-generation", "--json"))).toEqual({
    ok: true,
    generation: {
      selectedAt: next,
      script: "second.js",
      summary: null,
      scriptError: null,
      missingStarts: null,
    },
  });
  const pending = inspect("--map-generation");
  expect(pending).toContain("second.js (not live state)");
  expect(pending).toContain("No unambiguous MapGen completion record");
  expect(pending).not.toContain("map seed -7");

  yield* fs.writeFileString(modding, row("Map Script: old.js") + "x".repeat(2 ** 20) + "\n");
  expect(JSON.parse(inspect("--map-generation", "--json"))).toEqual({
    ok: true,
    generation: null,
  });
});

test(
  "linked CLI reads selected inventory and bounded generation evidence offline",
  { timeout: 60000 },
  () => runScoped(inspectLocalData)
);
