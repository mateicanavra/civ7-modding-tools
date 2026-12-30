import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

test("linked trace validates the attempt before selecting events", { timeout: 60_000 }, ({
  onTestFinished,
}) => {
  const home = mkdtempSync(join(tmpdir(), "civ7-trace-"));
  onTestFinished(() => rmSync(home, { recursive: true, force: true }));
  const linked = join(home, "civ7");
  symlinkSync(fileURLToPath(new URL("../bin/run.js", import.meta.url)), linked);
  const identity = { runId: "\uFFFD1", planFingerprint: "same-plan" };
  const manifest = JSON.stringify({ version: 2, ...identity, steps: [], layers: [] });
  const manifestPath = join(home, "manifest.json");
  writeFileSync(manifestPath, manifest);
  const start = { ...identity, tsMs: 0, kind: "run.start" };
  const step = { stepId: "trace.only", stageId: "morphology" };
  const data = { kind: "morphology.summary", count: 3 };
  const selected = { ...identity, tsMs: 1, ...step, stepIndex: 0, kind: "step.event", data };
  const excluded = { ...selected, tsMs: 2, data: { kind: "other" } };
  const finish = { ...identity, tsMs: 3, kind: "run.finish", success: true };
  const healthy = [start, selected, excluded, finish];

  function inspect(rows: readonly unknown[], kind = data.kind) {
    writeFileSync(join(home, "trace.jsonl"), rows.map((row) => JSON.stringify(row)).join("\n"));
    const result = spawnSync(
      linked,
      ["mapgen", "diagnostics", "trace", ".", "--event-kind", kind],
      {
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
      }
    );
    expect(result.error).toBeUndefined();
    expect(result.signal).toBeNull();
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  function report(events: unknown[], failed = false) {
    const output = { runDir: ".", count: events.length, events, ...(failed && { success: false }) };
    return { status: 0, stdout: JSON.stringify(output, null, 2) + "\n", stderr: "" };
  }
  const events = [{ tsMs: 1, ...step, kind: data.kind, data }];
  expect(inspect(healthy)).toEqual(report(events));
  expect(inspect(healthy, "absent")).toEqual(report([]));
  for (const rows of [
    healthy.map((row) => ({ ...row, runId: "attempt-b" })),
    [start, selected, { ...excluded, runId: "attempt-b" }, finish],
    [start, selected, { ...excluded, stepIndex: "0" }, finish],
    [
      start,
      selected,
      { ...excluded, stepId: "other", stepIndex: Number.MAX_SAFE_INTEGER + 1 },
      finish,
    ],
    [start, selected, excluded],
  ]) {
    expect(inspect(rows)).toEqual({
      status: 1,
      stdout: "",
      stderr: expect.stringContaining("trace.jsonl"),
    });
  }
  expect(inspect([start, selected, { ...finish, success: false }])).toEqual(report(events, true));
  const damaged = Buffer.from(manifest.replace("\uFFFD1", "r1"));
  damaged[damaged.indexOf("r1")] = 0xff;
  writeFileSync(manifestPath, damaged);
  expect(inspect(healthy)).toEqual({
    status: 1,
    stdout: "",
    stderr: expect.stringContaining("Invalid UTF-8 in manifest.json"),
  });
  writeFileSync(manifestPath, manifest);
  expect(inspect(healthy)).toEqual(report(events));
});
