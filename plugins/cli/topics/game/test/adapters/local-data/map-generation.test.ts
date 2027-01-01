import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ux } from "@oclif/core";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import inspect from "../../../src/commands/game/local-data/inspect";
import { inspectMapGeneration } from "../../../src/map-generation";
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
let root: string;

function write(name: string, text: string) {
  fs.writeFileSync(path.join(root, "Logs", name + ".log"), text);
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "civ7-generation-"));
  fs.mkdirSync(path.join(root, "Logs"));
  write("Modding", selection(1));
  write("Scripting", start(2) + result + finish(2));
  write("GameCore", row(2, "Player 0: Civilization - RANDOM"));
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

test("shows the latest signed seed and counters without exposing other data", async () => {
  write(
    "GameCore",
    row(0, "Player 2 lacks a starting location") + row(2, "Player 0: Civilization")
  );
  const output = vi.spyOn(ux, "stdout").mockImplementation(() => {});
  await run(inspect, ["--app-support-dir", root, "--map-generation", "--json"]);
  expect(JSON.parse(String(output.mock.calls[0][0]))).toEqual({
    ok: true,
    generation: {
      selectedAt: "2026-12-31 19:01:00",
      script,
      summary,
      scriptError: null,
      missingStarts: [],
    },
  });
  expect(output).toHaveBeenCalledTimes(1);
});

test("plain output labels disk evidence and keeps the signed seed and mismatches visible", async () => {
  const output = vi.spyOn(ux, "stdout").mockImplementation(() => {});
  await run(inspect, ["--app-support-dir", root, "--map-generation"]);
  const lines = output.mock.calls.map(([message]) => message).join("\n");
  expect(lines).toContain(script + " (not live state)");
  expect(lines).toContain("map seed -7, starts 10");
  expect(lines).toContain("cover mismatches: 1");
});

test("a failed restart supersedes the earlier completion", () => {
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
  expect(inspectMapGeneration(root)).toMatchObject({
    selectedAt: "2026-12-31 19:03:00",
    scriptError: "Uncaught Error: Wonder footprint differs: FEATURE_BERMUDA_TRIANGLE",
    summary: null,
    missingStarts: [0, 1],
  });
});

test("an unstarted load does not inherit the previous script's result", () => {
  write("Modding", selection(1) + selection(3));
  expect(inspectMapGeneration(root)).toMatchObject({ summary: null, missingStarts: null });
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
])("does not project a completion for %s", (_, text) => {
  write("Scripting", text);
  expect(inspectMapGeneration(root)?.summary).toBeNull();
});

test("selections in the same second cannot be attributed to a generation", () => {
  write("Modding", selection(1) + selection(1));
  expect(inspectMapGeneration(root)).toBeNull();
});

test("missing or partial selection is unavailable, not a successful previous attempt", () => {
  write("Modding", selection(1) + row(3, "Map Script: ").trimEnd());
  expect(inspectMapGeneration(root)).toBeNull();
  fs.unlinkSync(path.join(root, "Logs", "Modding.log"));
  expect(inspectMapGeneration(root)).toBeNull();
});
