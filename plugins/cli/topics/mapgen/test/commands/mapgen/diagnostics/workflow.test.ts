import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mapCatalog } from "@civ7/mapgen-catalog";
import { canonicalMapConfigDigest } from "@civ7/mapgen-catalog/digest";
import * as files from "@civ7/mapgen-diagnostics";
import { ux } from "@oclif/core";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import MapgenDiagnosticsDiff from "../../../../src/commands/mapgen/diagnostics/diff";
import MapgenDiagnosticsDump from "../../../../src/commands/mapgen/diagnostics/dump";
import MapgenDiagnosticsList from "../../../../src/commands/mapgen/diagnostics/list";
import MapgenDiagnosticsTrace from "../../../../src/commands/mapgen/diagnostics/trace";
import { run } from "../../../run";

const diagnostics = {
  ...files,
  readConfig: vi.fn((path: string) => {
    const bytes = readFileSync(path);
    return { value: JSON.parse(bytes.toString("utf8")), sha256: sha256(bytes) };
  }),
};

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

describe.sequential("MapGen diagnostic command workflow", () => {
  const outputRoot = mkdtempSync(join(tmpdir(), "civ7-mapgen-diagnostics-"));
  const messages: string[] = [];
  let runDir = "";
  let logSpy: ReturnType<typeof vi.spyOn>;

  function dump(root: string, ...extra: string[]) {
    return run(MapgenDiagnosticsDump(diagnostics), [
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
      root,
      ...extra,
    ]);
  }

  beforeAll(async () => {
    logSpy = vi.spyOn(ux, "stdout").mockImplementation((message = "") => {
      messages.push(String(message));
    });
    await dump(outputRoot, "--map-id", "swooper-earthlike");
    const receipt = JSON.parse(messages.at(-1) ?? "null") as {
      outputDir: string;
      runId: string;
    };
    expect(receipt).toMatchObject({
      planFingerprint: files.readPathVizManifest(receipt.outputDir).planFingerprint,
      inputs: {
        recipeId: "standard",
        configFileSha256: null,
        effectiveConfigDigest: canonicalMapConfigDigest(mapCatalog.choice("swooper-earthlike")),
      },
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

  test("dump distinguishes the original file from the effective recipe", async () => {
    const original = mapCatalog.choice("swooper-earthlike");
    const path = join(outputRoot, "download.json");
    const bytes = Buffer.from(JSON.stringify(original, null, 2) + "\n");
    const edited = JSON.parse(bytes.toString("utf8"));
    edited.config["hydrology-hydrography"].knobs.riverDensity = "dense";
    const dense = mapCatalog.admit(edited);

    async function inspect() {
      messages.length = 0;
      diagnostics.readConfig.mockClear();
      await dump(outputRoot, "--config-file", path);
      expect(diagnostics.readConfig).toHaveBeenCalledTimes(1);
      expect(messages).toHaveLength(1);
      const { runId, outputDir, inputs } = JSON.parse(messages[0]);
      expect(files.readPathVizManifest(outputDir).runId).toBe(runId);
      return inputs;
    }

    writeFileSync(path, bytes);
    const unchanged = await inspect();
    expect(unchanged).toEqual({
      recipeId: original.recipe,
      mapId: original.id,
      mapSizeId: "MAPSIZE_TINY",
      mapSeed: 1337,
      gameSeed: 7331,
      aliveMajorPlayerIds: [0, 1],
      configFileSha256: sha256(bytes),
      effectiveConfigDigest: canonicalMapConfigDigest(original),
    });
    const reformatted = Buffer.from(JSON.stringify(original));
    writeFileSync(path, reformatted);
    expect(await inspect()).toEqual({ ...unchanged, configFileSha256: sha256(reformatted) });

    const replacement = Buffer.from(JSON.stringify(dense));
    writeFileSync(path, replacement);
    const changed = await inspect();
    expect(changed).toEqual({
      ...unchanged,
      configFileSha256: sha256(replacement),
      effectiveConfigDigest: canonicalMapConfigDigest(dense),
    });
    expect(changed.effectiveConfigDigest).not.toBe(unchanged.effectiveConfigDigest);
  }, 180_000);

  test("refuses missing, competing, partial and unknown configurations before opening a dump", async () => {
    const path = join(outputRoot, "invalid.json");
    const root = join(outputRoot, "refused");
    const named = ["--map-id", "swooper-earthlike"];
    const file = ["--config-file", path];
    const choice = mapCatalog.choice("swooper-earthlike");
    writeFileSync(path, JSON.stringify(choice));
    messages.length = 0;
    for (const args of [
      [],
      [...named, ...file],
      ["--map-id", "unknown"],
      [...named, "--override", "{}"],
    ]) {
      await expect(dump(root, ...args)).rejects.toThrow();
    }
    for (const invalid of [
      {},
      { ...choice, config: {} },
      { ...choice, recipe: "unknown" },
      { ...choice, extra: 1 },
    ]) {
      writeFileSync(path, JSON.stringify(invalid));
      await expect(dump(root, ...file)).rejects.toThrow();
    }
    expect(existsSync(root)).toBe(false);
    expect(messages).toEqual([]);
  });

  test("dump rejects a file as the output root without printing a receipt", async () => {
    const blocked = join(outputRoot, "not-a-directory");
    writeFileSync(blocked, "preserve");
    messages.length = 0;
    await expect(dump(blocked, "--map-id", "swooper-earthlike")).rejects.toThrow(
      "Diagnostic dump incomplete"
    );
    expect(messages).toEqual([]);
    expect(readFileSync(blocked, "utf8")).toBe("preserve");
  }, 180_000);

  test.each([".", "..", "../source", "nested/label", "nested\\label"])(
    "a label cannot select an output path: %s",
    async (label) => {
      await expect(
        run(MapgenDiagnosticsDump(diagnostics), [
          "--map-id",
          "swooper-earthlike",
          "--map-size",
          "MAPSIZE_TINY",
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

  async function diffAgainst(otherDir: string, ...filter: string[]) {
    messages.length = 0;
    await run(MapgenDiagnosticsDiff(diagnostics), [runDir, otherDir, ...filter]);
    expect(messages).toHaveLength(1);
    const comparison: files.PathVizRunDiff = JSON.parse(messages[0]);
    expect(comparison.unmatched).toEqual({ left: [], right: [] });
    return comparison.diffs;
  }

  test("diff finds no changes in comparable foundation grids of the same run", async () => {
    const diffs = await diffAgainst(runDir, "--prefix", "foundation.");
    let compared = 0;
    for (const row of diffs) {
      expect(row.dataTypeKey).toMatch(/^foundation\./);
      if (row.outcome === "unsupported") {
        expect(row.reason).toBe("non-grid");
        expect(row).not.toHaveProperty("firstDifference");
        continue;
      }
      if (row.outcome !== "integer-comparison" && row.outcome !== "f32-comparison") {
        throw new Error(`Unexpected self-diff outcome for ${row.layerKey}: ${row.outcome}`);
      }
      expect(row.hamming).toBe(0);
      expect(row.hammingPct).toBe(0);
      expect(row.firstDifference).toBeNull();
      if (row.outcome === "f32-comparison") {
        expect(row.nonFiniteMismatchCount).toBe(0);
        expect(row.maxAbsDiff).toBeNull();
      }
      compared++;
    }
    expect(compared).toBeGreaterThan(0);
  });

  test("diff measures the Standard start grid and leaves its point overlay unsupported", async () => {
    const key = "placement.starts.startPosition";
    const rows = await diffAgainst(runDir, "--data-type-key", key);
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual(
      expect.objectContaining({
        outcome: "integer-comparison",
        format: "u16",
        hamming: 0,
        hammingPct: 0,
        firstDifference: null,
      })
    );
    const points = rows.find((row) => row.outcome === "unsupported");
    expect(points).toMatchObject({
      reason: "non-grid",
      layerKindA: "points",
      layerKindB: "points",
    });
    expect(points).not.toHaveProperty("hamming");
    expect(points).not.toHaveProperty("firstDifference");
  });

  test("diff distinguishes equal counts on opposite sides of a row boundary", async () => {
    const dataTypeKey = "foundation.plates.tileBoundaryType";
    const manifest = files.readPathVizManifest(runDir);
    const layer = files.pickLatestGridLayer(manifest, { dataTypeKey });
    const { values, width, height } = files.readU8Grid(runDir, layer);
    expect(height).toBeGreaterThan(1);

    const changed = mkdtempSync(join(outputRoot, "changed-"));
    const field = { format: "u8", data: { kind: "path", path: "changed.bin" } };
    writeFileSync(
      join(changed, "manifest.json"),
      JSON.stringify({ ...manifest, runId: "changed", layers: [{ ...layer, field }] })
    );

    for (const cell of [
      { index: width - 1, x: width - 1, y: 0 },
      { index: width, x: 0, y: 1 },
    ]) {
      const valueA = values[cell.index];
      const valueB = valueA === 0 ? 1 : 0;
      values[cell.index] = valueB;
      writeFileSync(join(changed, field.data.path), values);
      values[cell.index] = valueA;

      const diffs = await diffAgainst(changed, "--data-type-key", dataTypeKey);
      expect(diffs).toHaveLength(1);
      expect(diffs[0]).toMatchObject({
        layerKey: layer.layerKey,
        dataTypeKey,
        outcome: "integer-comparison",
        format: "u8",
        hamming: 1,
        hammingPct: 1 / values.length,
        firstDifference: { ...cell, valueA, valueB },
      });
    }
  });
});
