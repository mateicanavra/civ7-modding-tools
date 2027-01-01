import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileReadFailure, type ReadFiles } from "@civ7/filesystem";
import { Effect, Path } from "effect";
import { beforeEach, expect, test, vi } from "vitest";
import inspect from "../../../src/commands/game/local-data/inspect";
import { inspectMapGeneration } from "../../../src/map-generation";
import { localFiles } from "../../../src/services";
import { run } from "../../run";

const row = (minute: number, event: string) => `[2026-12-31 19:0${minute}:00]\t${event}\r\n`;
const script = "{example}/maps/example.js";
const selection = (minute: number) => row(minute, "Map Script: " + script);
const start = (minute: number) => row(minute, "Creating Context -  MapGeneration");
const finish = (minute: number) => row(minute, "Destroying Context -  MapGeneration");
const summary = {
  id: "example",
  mapSeed: -7,
  width: 96,
  height: 60,
  starts: 10,
  landWaterDifferences: 0,
  coverReadbackMismatches: 1,
};
const marker = "[MapGen] generation complete ";
const result = row(2, marker + JSON.stringify(summary));
const root = "/virtual";
const logs = new Map<string, string>();
const write = (name: string, text: string) => logs.set(root + "/Logs/" + name + ".log", text);
const unexpected = (): never => {
  throw new Error("Unexpected inventory or process access");
};
const files: ReadFiles = {
  list: unexpected,
  metadata: unexpected,
  tail: (file, limit) =>
    Effect.sync(() => {
      expect(limit).toBe(2 ** 20);
      const text = logs.get(file);
      if (text === undefined) return null;
      const bytes = new TextEncoder().encode(text);
      return { bytes: bytes.slice(-limit), revision: "same", truncated: bytes.length > limit };
    }),
};
const read = (source: ReadFiles = files) =>
  inspectMapGeneration(source, root).pipe(Effect.provide(Path.layer), Effect.runPromise);

beforeEach(() => {
  logs.clear();
  write("Modding", selection(1));
  write("Scripting", start(2) + result + finish(2));
  write("GameCore", row(2, "Player 0: Civilization - RANDOM"));
});

test("uses the declared requirement without Tuner, SQLite or inventory access", async () => {
  write(
    "GameCore",
    row(0, "Player 2 lacks a starting location") + row(2, "Player 0: Civilization")
  );
  const get = vi.fn(() => files);
  const command = inspect({
    paths: Path.layer,
    defaultRootSegments: () => [root],
    findSqlite3Path: unexpected,
    readTableCount: unexpected,
  });
  expect(
    await run(command, ["--map-generation", "--json"], { resources: { get }, clients: {} })
  ).toEqual({
    ok: true,
    generation: {
      selectedAt: "2026-12-31 19:01:00",
      script,
      summary,
      scriptError: null,
      missingStarts: [],
    },
  });
  expect(get).toHaveBeenCalledExactlyOnceWith(localFiles);
});

test("a conflicting disk selection never replaces supplied or denied evidence", async ({
  onTestFinished,
}) => {
  const physical = mkdtempSync(join(tmpdir(), "selection-"));
  onTestFinished(() => rmSync(physical, { recursive: true, force: true }));
  mkdirSync(join(physical, "Logs"));
  writeFileSync(join(physical, "Logs", "Modding.log"), row(0, "Map Script: physical.js"));
  const command = inspect({
    paths: Path.layer,
    defaultRootSegments: () => [physical],
    findSqlite3Path: unexpected,
    readTableCount: unexpected,
  });
  const invoke = (tail: ReadFiles["tail"]) =>
    run(command, ["--map-generation"], {
      resources: { get: () => ({ ...files, tail }) },
      clients: {},
    });
  expect(
    await invoke((file, limit) => files.tail(file.replace(physical, root), limit))
  ).toMatchObject({ generation: { script, summary } });
  const unavailable = new FileReadFailure({ reason: "unavailable", message: "denied" });
  await expect(invoke(() => Effect.fail(unavailable))).rejects.toMatchObject({ message: "denied" });
  const changed = new FileReadFailure({ reason: "changed", message: "changed" });
  expect(await invoke(() => Effect.fail(changed))).toEqual({ ok: true, generation: null });
});
test.each(["append", "replace"])("refuses mixed windows on selection %s", async (mode) => {
  let selected = false;
  const switching: ReadFiles = {
    ...files,
    tail: (file, limit) =>
      files.tail(file, limit).pipe(
        Effect.map((tail) => {
          if (!file.endsWith("Modding.log") || !tail) return tail;
          if (selected) return mode === "replace" ? { ...tail, revision: "replacement" } : tail;
          selected = true;
          if (mode === "append") write("Modding", selection(1) + selection(3));
          write(
            "Scripting",
            start(4) + row(4, marker + JSON.stringify({ ...summary, id: "other" })) + finish(4)
          );
          return tail;
        })
      ),
  };
  expect(await read(switching)).toBeNull();
});

test("a clipped first line cannot introduce a selection", async () => {
  const last = selection(1);
  write("Modding", "x".repeat(1 + 2 ** 20 - last.length) + last);
  expect(await read()).toBeNull();
});

test("a failed restart supersedes the earlier completion", async () => {
  write("Modding", selection(1) + selection(3));
  write(
    "Scripting",
    start(2) +
      result +
      finish(2) +
      start(4) +
      row(4, "Uncaught Error: Wonder footprint differs: FEATURE_BERMUDA_TRIANGLE") +
      "fs://game/example.js:53\n" +
      finish(4)
  );
  write(
    "GameCore",
    row(4, "Player 0 lacks a starting location") + row(4, "Player 1 lacks a starting location")
  );
  expect(await read()).toMatchObject({
    selectedAt: "2026-12-31 19:03:00",
    scriptError: "Uncaught Error: Wonder footprint differs: FEATURE_BERMUDA_TRIANGLE",
    summary: null,
    missingStarts: [0, 1],
  });
});

test("an unstarted load does not inherit the previous script's result", async () => {
  write("Modding", selection(1) + selection(3));
  expect(await read()).toMatchObject({ summary: null, missingStarts: null });
});

test.each([
  ["still running", start(2) + result],
  ["ambiguous", start(2) + result + result + finish(2)],
  ["broken JSON", start(2) + row(2, marker + "{") + finish(2)],
  [
    "invalid seed",
    start(2) + row(2, marker + JSON.stringify({ ...summary, mapSeed: 2 ** 31 })) + finish(2),
  ],
  ["unrelated context", start(2) + finish(2) + result],
  ["ambiguous generation", start(2) + result + finish(2) + start(3)],
])("does not project a completion for %s", async (_, text) => {
  write("Scripting", text);
  expect((await read())?.summary).toBeNull();
});

test("selections in the same second cannot be attributed to a generation", async () => {
  write("Modding", selection(1) + selection(1));
  expect(await read()).toBeNull();
});

test("missing or partial selection is unavailable, not a successful previous attempt", async () => {
  write("Modding", selection(1) + row(3, "Map Script: ").trimEnd());
  expect(await read()).toBeNull();
  logs.delete(root + "/Logs/Modding.log");
  expect(await read()).toBeNull();
});
