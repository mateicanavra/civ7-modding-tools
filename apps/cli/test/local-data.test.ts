import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

test("built CLI reads selected inventory and bounded generation evidence offline", {
  timeout: 60000,
}, ({ onTestFinished }) => {
  const root = mkdtempSync(join(tmpdir(), "civ7-local-data-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL("../bin/run.js", import.meta.url));
  function inspect(...args: string[]) {
    const result = spawnSync(
      cli,
      ["game", "local-data", "inspect", "--app-support-dir", root, ...args],
      {
        cwd: root,
        env: {
          PATH: process.env.PATH,
          HOME: root,
          TMPDIR: root,
          CIV7_TUNER_PORT: "invalid",
          CI: "1",
          NO_COLOR: "1",
          OCLIF_SKIP_NEW_VERSION_CHECK: "true",
        },
        encoding: "utf8",
        timeout: 15000,
      }
    );
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    return result.stdout;
  }
  mkdirSync(join(root, "Logs"));
  mkdirSync(join(root, "Saves", "SinglePlayer"), { recursive: true });
  writeFileSync(join(root, "Saves", "SinglePlayer", "AutoSave.Civ7Save"), "CIV7");
  const db = join(root, "gameplay-copy.sqlite");
  const sqlite = spawnSync("sqlite3", [db, "create table Things(id integer primary key);"]);
  if (sqlite.error) writeFileSync(db, "");
  else expect(sqlite.status).toBe(0);
  const row = (event: string) => "[2026-12-31 19:00:00] " + event + "\r\n";
  const summary = {
    id: "example",
    mapSeed: -7,
    width: 96,
    height: 60,
    starts: 10,
    landWaterDifferences: 0,
    coverReadbackMismatches: 1,
  };
  const modding = join(root, "Logs", "Modding.log");
  writeFileSync(modding, "x".repeat(2 ** 20) + "\n" + row("Map Script: example.js"));
  writeFileSync(
    join(root, "Logs", "Scripting.log"),
    row("Creating Context - MapGeneration") +
      row("[MapGen] generation complete " + JSON.stringify(summary)) +
      row("Destroying Context - MapGeneration")
  );
  writeFileSync(join(root, "Logs", "GameCore.log"), row("Player 1 lacks a starting location"));
  const { inventory } = JSON.parse(inspect("--json"));
  expect(inventory.authority.play).toContain("live authority");
  expect(inventory.authority.warning).toContain("does not prove current turn legality");
  expect(inventory.databases).toMatchObject([
    {
      relativePath: "gameplay-copy.sqlite",
      ...(sqlite.error ? { tableCountError: "sqlite3 unavailable" } : { tableCount: 1 }),
    },
  ]);
  expect(inventory.saves).toMatchObject([{ relativePath: "Saves/SinglePlayer/AutoSave.Civ7Save" }]);
  expect(inventory.logs).toHaveLength(3);
  expect(
    JSON.parse(inspect("--no-table-counts", "--max-logs", "1", "--json")).inventory.logs
  ).toHaveLength(1);
  expect(JSON.parse(inspect("--map-generation", "--json"))).toEqual({
    ok: true,
    generation: {
      selectedAt: "2026-12-31 19:00:00",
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
  writeFileSync(modding, row("Map Script: old.js") + "x".repeat(2 ** 20) + "\n");
  expect(JSON.parse(inspect("--map-generation", "--json"))).toEqual({ ok: true, generation: null });
});
