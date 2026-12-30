import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createVizLayerKey } from "@civ7/mapgen-viz";
import {
  createDiagnosticDumpAdapters,
  hammingU8,
  inventoryPathVizLayers,
  MissingGridLayerError,
  pickLatestGridLayer,
  readDumpTrace,
  readF32Grid,
  readI16Grid,
  readPathVizManifest,
  readTraceEvents,
  readU8Grid,
} from "../../src/index.js";

const fixtureDimensions = { width: 4, height: 4 } as const;

function withRunDirectory(run: (runDirectory: string) => void): void {
  const runDirectory = mkdtempSync(join(tmpdir(), "swooper-diagnostic-reader-"));
  try {
    run(runDirectory);
  } finally {
    rmSync(runDirectory, { recursive: true, force: true });
  }
}

function manifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const step = { stepId: "test.step", stageId: "foundation", stepIndex: 0 };
  return {
    version: 2,
    runId: "run-1",
    planFingerprint: "plan-1",
    steps: [step],
    layers: [
      {
        kind: "grid",
        layerKey: "test.step::test.grid::tile.hexOddQ::grid",
        dataTypeKey: "test.grid",
        stepId: step.stepId,
        stageId: step.stageId,
        stepIndex: step.stepIndex,
        spaceId: "tile.hexOddQ",
        bounds: [0, 0, fixtureDimensions.width, fixtureDimensions.height],
        dims: fixtureDimensions,
        field: { format: "u8", data: { kind: "path", path: "data/test-grid.bin" } },
        meta: { label: "Test grid" },
      },
    ],
    ...overrides,
  };
}

describe("serialized diagnostic evidence", () => {
  it("loads an owner-admitted visualization manifest from its run directory", () => {
    withRunDirectory((runDirectory) => {
      const input = manifest();
      writeFileSync(join(runDirectory, "manifest.json"), JSON.stringify(input));
      expect(JSON.stringify(readPathVizManifest(runDirectory))).toBe(JSON.stringify(input));
    });
  });

  it("inventories layers deterministically and selects the latest semantic grid", () => {
    withRunDirectory((runDirectory) => {
      const input = manifest();
      const firstLayer = (input.layers as Array<Record<string, unknown>>)[0];
      if (!firstLayer) throw new Error("Fixture layer is required.");
      const laterStep = { stepId: "test.later", stageId: "morphology", stepIndex: 3 };
      const laterLayer = {
        ...firstLayer,
        ...laterStep,
        layerKey: "test.later::test.grid::tile.hexOddQ::grid",
        field: {
          format: "u8",
          data: { kind: "path", path: "data/test-grid-later.bin" },
        },
      };
      input.steps = [laterStep, { stepId: "test.step", stageId: "foundation", stepIndex: 0 }];
      input.layers = [laterLayer, firstLayer];
      writeFileSync(join(runDirectory, "manifest.json"), JSON.stringify(input));

      const admitted = readPathVizManifest(runDirectory);
      expect(inventoryPathVizLayers(admitted).map((row) => row.stepIndex)).toEqual([0, 3]);
      expect(
        inventoryPathVizLayers(admitted, { dataTypeKey: "test.grid" }).map((row) => row.dataTypeKey)
      ).toEqual(["test.grid", "test.grid"]);
      expect(pickLatestGridLayer(admitted, { dataTypeKey: "test.grid" }).stepId).toBe("test.later");
    });
  });

  it("refuses same-step semantic ambiguity until variant identity is explicit", () => {
    withRunDirectory((runDirectory) => {
      const input = manifest();
      const baseLayer = (input.layers as Array<Record<string, unknown>>)[0];
      if (!baseLayer) throw new Error("Fixture layer is required.");
      const step = { stepId: "test.latest", stageId: "morphology", stepIndex: 4 };
      const variantLayer = (variantKey: string, path: string) => ({
        ...baseLayer,
        ...step,
        variantKey,
        layerKey: createVizLayerKey({
          stepId: step.stepId,
          dataTypeKey: "test.grid",
          variantKey,
          spaceId: "tile.hexOddQ",
          kind: "grid",
        }),
        field: { format: "u8", data: { kind: "path", path } },
      });
      input.steps = [step];
      input.layers = [
        variantLayer("raw", "data/test-grid-raw.bin"),
        variantLayer("smoothed", "data/test-grid-smoothed.bin"),
      ];
      writeFileSync(join(runDirectory, "manifest.json"), JSON.stringify(input));

      const admitted = readPathVizManifest(runDirectory);
      expect(() => pickLatestGridLayer(admitted, { dataTypeKey: "test.grid" })).toThrow(
        "Ambiguous latest grid layer"
      );
      expect(
        pickLatestGridLayer(admitted, {
          dataTypeKey: "test.grid",
          variantKey: "smoothed",
          spaceId: "tile.hexOddQ",
        }).variantKey
      ).toBe("smoothed");
    });
  });

  it("distinguishes an absent grid from an ambiguous selector", () => {
    withRunDirectory((runDirectory) => {
      writeFileSync(join(runDirectory, "manifest.json"), JSON.stringify(manifest()));
      const admitted = readPathVizManifest(runDirectory);

      expect(() => pickLatestGridLayer(admitted, { dataTypeKey: "test.missing" })).toThrow(
        MissingGridLayerError
      );
      expect(() => pickLatestGridLayer(admitted, { dataTypeKey: "test.grid" })).not.toThrow();
    });
  });

  it("counts exact unsigned-byte differences and refuses mismatched cardinality", () => {
    expect(hammingU8(new Uint8Array([1, 2, 3]), new Uint8Array([1, 9, 8]))).toBe(2);
    expect(() => hammingU8(new Uint8Array(1), new Uint8Array(2))).toThrow(
      "Hamming length mismatch"
    );
  });

  it("distinguishes a literal replacement character from invalid UTF-8 anywhere in a dump", () => {
    withRunDirectory((dir) => {
      const manifestPath = join(dir, "manifest.json");
      const tracePath = join(dir, "trace.jsonl");
      const identity = { runId: "\uFFFD1", planFingerprint: "plan-1" };
      const start = { ...identity, tsMs: 1, kind: "run.start" };
      const finish = { ...identity, tsMs: 2, kind: "run.finish", success: true };
      const trace = [start, finish].map((row) => JSON.stringify(row)).join("\n");
      const input = JSON.stringify(manifest(identity));
      writeFileSync(manifestPath, input);
      writeFileSync(tracePath, trace);
      expect(readDumpTrace(dir).success).toBe(true);

      function corrupt(text: string, token: string) {
        const bytes = Buffer.from(text);
        const offset = bytes.indexOf(token);
        expect(offset).toBeGreaterThanOrEqual(0);
        bytes[offset] = 0xff;
        return bytes;
      }
      writeFileSync(manifestPath, corrupt(input.replace("\uFFFD1", "r1"), "r1"));
      expect(() => readDumpTrace(dir)).toThrow("Invalid UTF-8 in manifest.json");
      const unusedStep = { stepId: "unused", stageId: "foundation", stepIndex: 0 };
      const unrelated = JSON.stringify(manifest({ ...identity, steps: [unusedStep], layers: [] }));
      writeFileSync(manifestPath, corrupt(unrelated, "unused"));
      expect(() => readPathVizManifest(dir)).toThrow("Invalid UTF-8 in manifest.json");
      writeFileSync(manifestPath, '{"runId": privateToken}');
      expect(() => readDumpTrace(dir)).toThrow(/^Invalid JSON at manifest\.json\.$/);
      writeFileSync(manifestPath, input);
      writeFileSync(tracePath, corrupt(trace.replace("\uFFFD1", "r1"), "r1"));
      expect(() => readDumpTrace(dir)).toThrow("Invalid UTF-8 in trace.jsonl");
      writeFileSync(tracePath, trace);
      expect(readDumpTrace(dir).success).toBe(true);
    });
  });

  it("requires safe indices even on steps absent from the manifest", () => {
    withRunDirectory((dir) => {
      writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest()));
      const identity = { runId: "run-1", planFingerprint: "plan-1" };
      const rows = [
        { ...identity, tsMs: 1, kind: "run.start" },
        {
          ...identity,
          tsMs: 2,
          kind: "step.start",
          stepId: "trace.only",
          stageId: "foundation",
          stepIndex: Number.MAX_SAFE_INTEGER,
        },
        { ...identity, tsMs: 3, kind: "run.finish", success: true },
      ];
      const path = join(dir, "trace.jsonl");
      const text = rows.map((row) => JSON.stringify(row)).join("\n");
      writeFileSync(path, text);
      expect(readDumpTrace(dir).success).toBe(true);
      writeFileSync(path, text.replace("9007199254740991", "9007199254740993"));
      expect(() => readDumpTrace(dir)).toThrow("Unsafe step index at trace.jsonl line 2");
    });
  });

  it("binds every trace row to one framed attempt without requiring a layer per step", () => {
    withRunDirectory((dir) => {
      const identity = { runId: "run-1", planFingerprint: "plan-1" };
      const start = { ...identity, tsMs: 1, kind: "run.start" } as const;
      const event = {
        ...identity,
        tsMs: 2,
        kind: "step.event",
        stepId: "trace.only",
        stageId: "morphology",
        stepIndex: 1,
        data: { kind: "morphology.summary", count: 0 },
      } as const;
      const finish = { ...identity, tsMs: 3, kind: "run.finish", success: false } as const;
      const tracePath = join(dir, "trace.jsonl");
      function inspect(...rows: unknown[]) {
        writeFileSync(tracePath, rows.map((row) => JSON.stringify(row)).join("\r\n") + "\r\n");
        return readDumpTrace(dir);
      }
      writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest()));
      expect(inspect(start, event, finish)).toEqual({
        success: false,
        events: [start, event, finish],
      });
      expect(inspect(start, { ...finish, success: true }).success).toBe(true);

      for (const bad of [
        { runId: "other" },
        { planFingerprint: "other" },
        { runId: 1 },
        { tsMs: "2" },
        { stepIndex: "1" },
        { extra: true },
        { stepIndex: 0 },
        { stepId: "test.step" },
        { stageId: "foundation" },
      ]) {
        expect(() => inspect(start, event, { ...event, ...bad }, finish)).toThrow("line 3");
      }
      expect(() => inspect(start, { ...finish, success: "false" })).toThrow("line 2");
      expect(() => inspect(event, finish)).toThrow("run.start");
      expect(() => inspect(start, start, finish)).toThrow("run.start");
      expect(() => inspect(start, event)).toThrow("run.finish");
      expect(() => inspect(start, finish, finish)).toThrow("run.finish");
      expect(() => inspect(start, finish, event)).toThrow("run.finish");

      for (const broken of ["", "{", "null"]) {
        writeFileSync(
          tracePath,
          [JSON.stringify(start), broken, JSON.stringify(finish)].join("\n")
        );
        expect(() => readDumpTrace(dir)).toThrow("line 2");
      }
      writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest({ version: 1 })));
      expect(() => inspect(start, finish)).toThrow("manifest");
    });
  });

  it("returns the complete trace union and drops malformed rows", () => {
    withRunDirectory((runDirectory) => {
      mkdirSync(join(runDirectory, "data"));
      const events = [
        {
          tsMs: 1,
          runId: "run-1",
          planFingerprint: "plan-1",
          kind: "run.start",
        },
        {
          tsMs: 2,
          runId: "run-1",
          planFingerprint: "plan-1",
          kind: "step.start",
          stepId: "test.step",
          stageId: "foundation",
          stepIndex: 0,
        },
        {
          tsMs: 3,
          runId: "run-1",
          planFingerprint: "plan-1",
          kind: "step.event",
          stepId: "test.step",
          stageId: "foundation",
          stepIndex: 0,
          data: { kind: "test.summary", count: 3 },
        },
        {
          tsMs: 4,
          runId: "run-1",
          planFingerprint: "plan-1",
          kind: "step.finish",
          stepId: "test.step",
          stageId: "foundation",
          stepIndex: 0,
          durationMs: 2,
          success: true,
        },
        {
          tsMs: 5,
          runId: "run-1",
          planFingerprint: "plan-1",
          kind: "run.finish",
          success: true,
        },
      ] as const;
      writeFileSync(
        join(runDirectory, "trace.jsonl"),
        [
          ...events.map((event) => JSON.stringify(event)),
          JSON.stringify({
            tsMs: 6,
            runId: "run-1",
            planFingerprint: "plan-1",
            kind: "step.start",
            stepId: "test.step",
          }),
          JSON.stringify({ ...events[0], extra: true }),
          "not-json",
        ].join("\n")
      );

      expect(readTraceEvents(runDirectory)).toEqual([...events]);
    });
  });

  it("refuses a binary symlink that escapes the admitted run directory", () => {
    const outsideDirectory = mkdtempSync(join(tmpdir(), "swooper-diagnostic-outside-"));
    try {
      withRunDirectory((runDirectory) => {
        mkdirSync(join(runDirectory, "data"));
        const outsidePath = join(outsideDirectory, "outside.bin");
        writeFileSync(outsidePath, new Uint8Array([7]));
        symlinkSync(outsidePath, join(runDirectory, "data", "test-grid.bin"));
        writeFileSync(join(runDirectory, "manifest.json"), JSON.stringify(manifest()));

        const admitted = readPathVizManifest(runDirectory);
        const [layer] = admitted.layers;
        if (!layer) throw new Error("Fixture layer is required.");
        expect(() => readU8Grid(runDirectory, layer)).toThrow("escapes its admitted run directory");
      });
    } finally {
      rmSync(outsideDirectory, { recursive: true, force: true });
    }
  });

  for (const { field, read } of [
    { field: { format: "u8", values: new Uint8Array([1, 2]) }, read: readU8Grid },
    { field: { format: "i16", values: new Int16Array([1, 2]) }, read: readI16Grid },
    { field: { format: "f32", values: new Float32Array([1, 2]) }, read: readF32Grid },
  ] as const) {
    it(`verifies dump slot and payload independently when reading ${field.format} grids`, () => {
      withRunDirectory((outputRoot) => {
        const { facetSinks } = createDiagnosticDumpAdapters({ outputRoot });
        const projection = {
          kind: "grid",
          spaceId: "tile.hexOddQ",
          dims: { width: 2, height: 1 },
          field,
        } as const;
        facetSinks.viz?.(
          [
            { ...projection, dataTypeKey: "test.first" },
            { ...projection, dataTypeKey: "test.second" },
          ],
          {
            runId: "run",
            planFingerprint: "plan",
            stepId: "test.step",
            stageId: "test",
            stepIndex: 0,
          }
        );
        const dir = join(outputRoot, "run");
        const saved = readPathVizManifest(dir);
        const first = pickLatestGridLayer(saved, { dataTypeKey: "test.first" });
        const second = pickLatestGridLayer(saved, { dataTypeKey: "test.second" });
        const slot = createHash("sha256")
          .update(JSON.stringify([first.layerKey, "grid-values", null]))
          .digest("hex");
        const digest = createHash("sha256").update(field.values).digest("hex");
        expect(first.field.data.path).toBe(`data/slot-${slot}__sha256-${digest}.bin`);
        expect([...read(dir, first).values]).toEqual([1, 2]);
        expect([...read(dir, second).values]).toEqual([1, 2]);

        // Identical contents isolate a slot mismatch from a payload mismatch.
        const swapped = { ...first, field: { ...first.field, data: second.field.data } };
        expect(() => read(dir, swapped)).toThrow("mismatched binary slot");

        const path = join(dir, first.field.data.path);
        const changed = field.values.slice();
        changed[0] = 3;
        writeFileSync(path, changed);
        expect(inventoryPathVizLayers(readPathVizManifest(dir))).toHaveLength(2);
        expect(() => read(dir, first)).toThrow("mismatched payload digest");
        writeFileSync(path, field.values);
        expect([...read(dir, first).values]).toEqual([1, 2]);

        for (const manual of ["changed.bin", "data/slot-example__sha256-deadbeef.bin"]) {
          writeFileSync(join(dir, manual), changed);
          const data = { ...first.field.data, path: manual };
          expect([...read(dir, { ...first, field: { ...first.field, data } }).values]).toEqual([
            3, 2,
          ]);
        }
      });
    });
  }

  it("refuses truncated or padded grid bytes before typed decoding", () => {
    for (const fixture of [
      { format: "u8", bytes: new Uint8Array([1]), read: readU8Grid, expected: 2 },
      { format: "i16", bytes: new Uint8Array([1, 0, 2]), read: readI16Grid, expected: 4 },
      { format: "u8", bytes: new Uint8Array([1, 2, 3]), read: readU8Grid, expected: 2 },
    ] as const) {
      withRunDirectory((runDirectory) => {
        mkdirSync(join(runDirectory, "data"));
        const input = manifest();
        const layer = (input.layers as Array<Record<string, unknown>>)[0];
        if (!layer) throw new Error("Fixture layer is required.");
        layer.dims = { width: 2, height: 1 };
        layer.bounds = [0, 0, 2, 1];
        layer.field = {
          format: fixture.format,
          data: { kind: "path", path: "data/test-grid.bin" },
        };
        writeFileSync(join(runDirectory, "manifest.json"), JSON.stringify(input));
        writeFileSync(join(runDirectory, "data", "test-grid.bin"), fixture.bytes);

        const admitted = readPathVizManifest(runDirectory);
        const admittedLayer = admitted.layers[0];
        if (!admittedLayer) throw new Error("Admitted fixture layer is required.");
        expect(() => fixture.read(runDirectory, admittedLayer)).toThrow(
          `requires exactly ${fixture.expected} bytes`
        );
      });
    }
  });
});
