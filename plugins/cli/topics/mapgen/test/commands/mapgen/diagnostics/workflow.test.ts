import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as files from "@swooper/mapgen-diagnostics";

const diagnostics = {
  ...files,
  readConfig: (path: string) => JSON.parse(readFileSync(path, "utf8")),
};

import { tmpdir } from "node:os";
import { join } from "node:path";
import { ux } from "@oclif/core";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import MapgenDiagnosticsDiff from "../../../../src/commands/mapgen/diagnostics/diff";
import MapgenDiagnosticsDump from "../../../../src/commands/mapgen/diagnostics/dump";
import MapgenDiagnosticsList from "../../../../src/commands/mapgen/diagnostics/list";
import MapgenDiagnosticsTrace from "../../../../src/commands/mapgen/diagnostics/trace";
import { run } from "../../../run";

describe.sequential("MapGen diagnostic command workflow", () => {
  const outputRoot = mkdtempSync(join(tmpdir(), "civ7-mapgen-diagnostics-"));
  const messages: string[] = [];
  let runDir = "";
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeAll(async () => {
    logSpy = vi.spyOn(ux, "stdout").mockImplementation((message = "") => {
      messages.push(String(message));
    });
    await run(MapgenDiagnosticsDump(diagnostics), [
      "--map-size",
      "MAPSIZE_TINY",
      "--map-seed",
      "1337",
      "--game-seed=7331",
      "--players",
      "0,1",
      "--label",
      "workflow",
      "--output-root",
      outputRoot,
    ]);
    const receipt = JSON.parse(messages.at(-1) ?? "null") as {
      outputDir: string;
      runId: string;
    };
    expect(receipt).toMatchObject({
      execution: { source: "headless", unavailable: expect.any(Array) },
    });
    runDir = receipt.outputDir;
  }, 180_000);

  afterAll(() => {
    logSpy.mockRestore();
    rmSync(outputRoot, { force: true, recursive: true });
  });

  test("dump publishes a manifest and trace for the complete Standard recipe", () => {
    expect(existsSync(join(runDir, "manifest.json"))).toBe(true);
    expect(existsSync(join(runDir, "trace.jsonl"))).toBe(true);
  });

  test.each([".", "..", "../source", "nested/label", "nested\\label"])(
    "a label cannot select an output path: %s",
    async (label) => {
      await expect(
        run(MapgenDiagnosticsDump(diagnostics), [
          "--map-seed",
          "1337",
          "--game-seed=7331",
          "--players",
          "0,1",
          "--label",
          label,
          "--output-root",
          join(outputRoot, "scoped"),
        ])
      ).rejects.toThrow("--label must be a single directory name");
      expect(existsSync(join(outputRoot, "scoped"))).toBe(false);
    }
  );

  test("list and trace read the dump through the diagnostic package", async () => {
    messages.length = 0;
    await run(MapgenDiagnosticsList(diagnostics), [runDir, "--prefix", "foundation."]);
    const inventory = JSON.parse(messages.at(-1) ?? "null") as {
      layers: { dataTypeKey: string }[];
    };
    expect(inventory.layers.length).toBeGreaterThan(0);
    expect(inventory.layers.every((layer) => layer.dataTypeKey.startsWith("foundation."))).toBe(
      true
    );
    await run(MapgenDiagnosticsList(diagnostics), [
      runDir,
      "--prefix",
      "hydrology.",
      "--data-type-key",
      inventory.layers[0].dataTypeKey,
    ]);
    expect(JSON.parse(messages.at(-1) ?? "null").layers).toEqual([]);

    messages.length = 0;
    await run(MapgenDiagnosticsTrace(diagnostics), [runDir, "--event-prefix", "morphology."]);
    const trace = JSON.parse(messages.at(-1) ?? "null") as { count: number };
    expect(trace.count).toBeGreaterThan(0);
  });

  test("invalid flags and malformed manifests fail before printing inventory", async () => {
    messages.length = 0;
    const broken = mkdtempSync(join(outputRoot, "broken-"));
    writeFileSync(join(broken, "manifest.json"), "{");
    await expect(run(MapgenDiagnosticsList(diagnostics), [broken])).rejects.toThrow();
    await expect(run(MapgenDiagnosticsList(diagnostics), [runDir, "--json"])).rejects.toThrow();
    expect(messages).toEqual([]);
  });

  test("diff proves an exact run is identical to itself", async () => {
    messages.length = 0;
    await run(MapgenDiagnosticsDiff(diagnostics), [runDir, runDir, "--prefix", "foundation."]);
    const comparison = JSON.parse(messages.at(-1) ?? "null") as {
      diffs: Array<{ hammingDistance?: number; maxAbsDiff?: number }>;
      unmatched: { left: unknown[]; right: unknown[] };
    };
    expect(comparison.diffs.length).toBeGreaterThan(0);
    expect(comparison.unmatched).toEqual({ left: [], right: [] });
    expect(
      comparison.diffs.every(
        (diff) => (diff.hammingDistance ?? 0) === 0 && (diff.maxAbsDiff ?? 0) === 0
      )
    ).toBe(true);
  });
});
