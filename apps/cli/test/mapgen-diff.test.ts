import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

test("linked diff preserves floats and rejects partial output", { timeout: 60_000 }, ({
  onTestFinished,
}) => {
  const home = mkdtempSync(join(tmpdir(), "civ7-diff-"));
  onTestFinished(() => rmSync(home, { recursive: true, force: true }));
  const linked = join(home, "civ7");
  symlinkSync(fileURLToPath(new URL("../bin/run.js", import.meta.url)), linked);
  const step = { stepId: "step", stageId: "stage", stepIndex: 0 };
  const layers = ["test.zero", "test.infinity", "test.nan"].map((dataTypeKey) => ({
    ...step,
    kind: "grid",
    layerKey: `step::${dataTypeKey}::tile.hexOddQ::grid`,
    dataTypeKey,
    spaceId: "tile.hexOddQ",
    bounds: [0, 0, 5, 1],
    dims: { width: 5, height: 1 },
    field: { format: "f32", data: { kind: "path", path: `${dataTypeKey}.bin` } },
  }));
  for (const runId of ["a", "b"]) {
    const dir = join(home, runId);
    mkdirSync(dir);
    const manifest = { version: 2, runId, planFingerprint: "plan", steps: [step], layers };
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
    const a = runId === "a";
    const zero = a ? [NaN, -0, Infinity, -Infinity, 2] : [NaN, 0, -Infinity, -Infinity, 9];
    writeFileSync(join(dir, "test.zero.bin"), new Float32Array(zero));
    const infinity = new Float32Array([a ? Infinity : -Infinity, 0, 0, 0, 0]);
    writeFileSync(join(dir, "test.infinity.bin"), infinity);
    writeFileSync(join(dir, "test.nan.bin"), new Float32Array([a ? 1 : NaN, 0, 0, 0, 0]));
  }

  function diff(...flags: string[]) {
    const result = spawnSync(linked, ["mapgen", "diagnostics", "diff", "a", "b", ...flags], {
      cwd: home,
      env: {
        PATH: process.env.PATH,
        HOME: home,
        TMPDIR: home,
        CI: "1",
        NO_COLOR: "1",
        OCLIF_SKIP_NEW_VERSION_CHECK: "true",
      },
      encoding: "utf8",
      timeout: 10_000,
    });
    expect(result.error).toBeUndefined();
    expect(result.signal).toBeNull();
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  const all = diff("--prefix", "test.");
  expect(all).toMatchObject({ status: 0, stderr: "" });
  const { diffs } = JSON.parse(all.stdout);
  expect(diffs).toMatchObject([
    {
      dataTypeKey: "test.zero",
      hamming: 3,
      hammingPct: 3 / 5,
      nonFiniteMismatchCount: 1,
      maxAbsDiff: 7,
      firstDifference: { index: 1, valueA: "-0", valueB: 0, x: 1, y: 0 },
    },
    {
      dataTypeKey: "test.infinity",
      maxAbsDiff: null,
      firstDifference: { index: 0, valueA: "Infinity", valueB: "-Infinity" },
    },
    {
      dataTypeKey: "test.nan",
      maxAbsDiff: null,
      firstDifference: { index: 0, valueA: 1, valueB: "NaN" },
    },
  ]);

  writeFileSync(join(home, "b", "test.nan.bin"), new Uint8Array(19));
  expect(diff()).toEqual({ status: 1, stdout: "", stderr: expect.stringContaining("test.nan") });
  const selected = diff("--data-type-key", "test.zero");
  expect(selected).toMatchObject({ status: 0, stderr: "" });
  expect(JSON.parse(selected.stdout).diffs).toEqual([diffs[0]]);
});
