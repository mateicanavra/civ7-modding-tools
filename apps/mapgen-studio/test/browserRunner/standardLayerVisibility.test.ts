import { getCiv7StandardMapSizePreset } from "@civ7/map-policy";
import { mapCatalog } from "@civ7/mapgen-catalog";
import { describe, expect, it, vi } from "vitest";
import type {
  BrowserRunEvent,
  BrowserRunnerInputs,
  BrowserRunRequest,
} from "@/browser-runner/protocol";
import {
  type AcceptedPreview,
  collectPreviewGrid,
  type PreviewGrids,
  previewImpact,
} from "@/features/browserRunner/previewImpact";
import { getRecipeDefaultCanonicalConfig } from "@/features/configAuthoring/canonicalConfig";
import { changeOverlay, transition } from "@/features/explore/changes";
import { TEST_BROWSER_RUN_INITIAL_SETUP, TEST_MAP_SIZE } from "../setup";

type WorkerHarness = {
  events: BrowserRunEvent[];
  postMessage(event: BrowserRunEvent): void;
  onmessage: ((ev: { data: BrowserRunRequest }) => void) | null;
};

type WorkerHarnessOptions = Readonly<{
  setup?: BrowserRunnerInputs["initialSetup"];
  failVizDataTypeKey?: string;
  document?: BrowserRunnerInputs["canonicalConfig"];
  aliveMajorPlayerIds?: readonly number[];
}>;

const TEST_RUN_TOKEN = "standard-layer-visibility";

const workerModuleHarness = vi.hoisted(() => {
  const events: BrowserRunEvent[] = [];
  let options: WorkerHarnessOptions | undefined;
  let didFailVizPost = false;
  const harness: WorkerHarness = {
    events,
    postMessage(event) {
      if (
        options?.failVizDataTypeKey &&
        event.type === "viz.layer.upsert" &&
        event.layer.dataTypeKey === options.failVizDataTypeKey &&
        !didFailVizPost
      ) {
        didFailVizPost = true;
        throw new Error("private worker sink detail");
      }
      events.push(event);
    },
    onmessage: null,
  };

  Object.defineProperty(globalThis, "self", {
    value: harness,
    configurable: true,
  });

  return {
    harness,
    configure(next: WorkerHarnessOptions | undefined) {
      events.length = 0;
      options = next;
      didFailVizPost = false;
    },
  };
});

import "@/browser-runner/pipeline.worker.ts?standard-layer-visibility";

function visibilityOf(
  layer: Extract<BrowserRunEvent, { type: "viz.layer.upsert" }>["layer"]
): string {
  return layer.meta?.visibility === "hidden" || layer.meta?.visibility === "debug"
    ? layer.meta.visibility
    : "default";
}

async function runRecipeInWorker(options?: WorkerHarnessOptions): Promise<BrowserRunEvent[]> {
  workerModuleHarness.configure(options);
  const { harness } = workerModuleHarness;

  if (typeof harness.onmessage !== "function")
    throw new Error("pipeline worker did not install onmessage");

  harness.onmessage({
    data: {
      type: "run.start",
      runToken: TEST_RUN_TOKEN,
      generation: 1,
      canonicalConfig: options?.document ?? getRecipeDefaultCanonicalConfig("standard"),
      initialSetup: options?.setup ?? {
        ...TEST_BROWSER_RUN_INITIAL_SETUP,
        aliveMajorPlayerIds: options?.aliveMajorPlayerIds ?? [0, 1],
      },
    },
  });

  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    const terminal = harness.events.find(
      (event) =>
        event.type === "run.finished" || event.type === "run.error" || event.type === "run.canceled"
    );
    if (terminal) break;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  return harness.events;
}

async function capture(
  request: BrowserRunnerInputs,
  generation: number,
  failVizDataTypeKey?: string
): Promise<AcceptedPreview> {
  const events = await runRecipeInWorker({
    document: request.canonicalConfig,
    setup: request.initialSetup,
    failVizDataTypeKey,
  });
  expect(events.filter((e) => e.type === "run.started")).toHaveLength(1);
  const finished = events.find((e) => e.type === "run.finished");
  if (!finished?.inputs) throw Error("Incomplete preview: " + JSON.stringify(events.at(-1)));
  const grids: PreviewGrids = new Map();
  for (const event of events) {
    if (event.type === "viz.layer.upsert") collectPreviewGrid(grids, event.layer);
  }
  return {
    request,
    generation,
    inputs: structuredClone(finished.inputs),
    grids,
    selection: finished.inspection?.selection,
    inspection: finished.inspection,
  };
}

describe("preview consequences", () => {
  const large = getCiv7StandardMapSizePreset("MAPSIZE_LARGE");
  const initialSetup = {
    ...TEST_BROWSER_RUN_INITIAL_SETUP,
    mapSizeId: large.id,
    dimensions: large.dimensions,
    mapSeed: -315697329,
  };
  const base = getRecipeDefaultCanonicalConfig("orison-heartlands");
  const request = (edits: Record<string, number | { referenceSea: number }> = {}) => ({
    initialSetup,
    canonicalConfig: { ...base, config: { ...base.config, ...edits } },
  });

  it("draws the exact shoreline transitions counted in two accepted previews", async () => {
    const anchor = { referenceSea: 0.38 };
    const a = await capture(request({ anchor }), 1);
    const b = await capture(request({ anchor, sea: 0.6 }), 2);
    const { spatial } = previewImpact(b, a);
    expect(spatial?.fields[0]).toMatchObject({ label: "Land and water", changed: 204 });
    expect(spatial?.fields.find((field) => field.label === "Land before erosion")?.changed).toBe(
      203
    );
    expect(previewImpact(a, a).spatial?.fields[0]).toMatchObject({
      label: "Land and water",
      changed: 0,
    });
    const absent = new Map(b.grids);
    absent.delete(spatial!.fields[0].id);
    const next = previewImpact({ ...b, grids: absent }, a).spatial;
    expect(next?.fields[0].label).toBe("River channels");
    expect(next?.fields.some((field) => field.label === "Land and water")).toBe(false);
    const field = spatial!.fields.find((f) => f.label === "Land and water")!;
    expect(field.changed).toBe(204);
    expect(spatial!.before).toBe(a.inspection!);
    const map = b.inspection!.grid;
    const { marks, legend } = changeOverlay(field);
    const colors = new Map(marks.map(({ index, color }) => [index, color]));
    expect(colors.size).toBe(204);
    const transitions = map.cells.map((tile, index) => {
      const before = spatial!.before.grid.cells[index].biome;
      const from = before === "marine" ? "Water" : "Land";
      const to = tile.biome === "marine" ? "Water" : "Land";
      return [
        transition(field, index),
        from === to ? to : `${from} → ${to}`,
        colors.get(index),
      ] as const;
    });
    expect(transitions.filter(([actual, expected]) => actual !== expected)).toEqual([]);
    expect(transitions.filter(([name]) => name.includes("→"))).toHaveLength(204);
    const drowned = transitions.filter(([name]) => name === "Land → Water");
    expect(drowned.length).toBeGreaterThan(0);
    expect(legend[1][1]).toBe(`${drowned.length} to Water`);
    expect(legend[0][1]).toBe(`${204 - drowned.length} to Land`);
    for (const [i, [name, , color]] of transitions.entries()) {
      expect(color, "hex " + i).toBe(
        name.includes("→") ? legend[name === "Land → Water" ? 1 : 0][0] : undefined
      );
    }
    expect(previewImpact({ ...b, inspection: undefined }, a).spatial).toBeUndefined();
    const other = { ...b.request, initialSetup: { ...initialSetup, mapSeed: 1 } };
    expect(previewImpact({ ...b, request: other }, a).spatial).toBeUndefined();
    const c = await capture(request({ anchor, sea: 0.52 }), 3);
    expect(c.inspection?.selection?.index).toBe(2);
    expect(previewImpact(c, a).spatial?.edits).toEqual([
      { path: "Sea datum", before: "0.38", after: "0.52" },
    ]);
  }, 60000);

  it("distinguishes reranking from flooding and repeated previews from absent layers", async () => {
    const a = await capture(request(), 1);
    const b = await capture(request({ sea: 0.6 }), 2);
    const change = previewImpact(b, a);
    expect(change.selection?.index).toBe(0);
    expect(change.comparison?.selection?.index).toBe(2);
    expect(change.comparison?.edits).toEqual([{ path: "Sea datum", before: "0.38", after: "0.6" }]);
    expect(change.comparison?.inputs).toMatchObject([
      { step: "lithosphere.drift", edits: [{ path: "sea", before: "0.38", after: "0.6" }] },
    ]);
    expect(JSON.parse(change.comparison!.inputs[0].resolved)).toEqual({ sea: 0.6, anchor: "auto" });
    expect(change.comparison?.fields.find((row) => row.label === "Land and water")?.changed).toBe(
      2059
    );
    const replay = await capture(request({ sea: 0.6 }), 3);
    const same = previewImpact(replay, b).comparison;
    expect(same?.fields).toHaveLength(13);
    expect(same?.fields.every((row) => row.changed === 0)).toBe(true);
    expect(same?.inputs).toEqual([]);
    const diagnostics = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const incomplete = await capture(request({ sea: 0.6 }), 4, "heartlands.sediment");
      expect(
        previewImpact(incomplete, replay).spatial!.fields.some((f) => f.label === "Sediment")
      ).toBe(false);
      expect(
        previewImpact(incomplete, replay).comparison?.fields.find((row) => row.label === "Sediment")
          ?.changed
      ).toBeNull();
      expect(diagnostics).toHaveBeenCalledWith(expect.stringContaining("viz.emit failed"));
    } finally {
      diagnostics.mockRestore();
    }
  }, 60000);

  it("recovery directly enters two steps without changing vigor, rivers or continents", async () => {
    const a = await capture(request(), 1);
    const b = await capture(request({ recovery: 1.5 }), 2);
    const report = previewImpact(b, a);
    const steps = ["biosphere.canopy", "biosphere.succession"];
    expect(report.controls.find((c) => c.label === "Forest recovery")?.readers).toEqual(steps);
    expect(report.comparison?.inputs.map((row) => row.step)).toEqual(steps);
    expect(report.comparison?.reach.map((row) => row.step)).toEqual([
      ...steps,
      "heartlands.provenance",
      "effects.realize-map",
    ]);
    const tiles = (label: string) =>
      report.comparison?.fields.find((row) => row.label === label)?.changed;
    expect(tiles("Rainforest")).toBe(14);
    expect(tiles("Vegetation cover")).toBe(87);
    expect(tiles("Grove potential")).toBe(1857);
    expect(report.comparison?.fields.filter((row) => row.changed === 0)).toHaveLength(10);
    for (const label of [
      "Growth potential",
      "River channels",
      "Continental shield",
      "Land and water",
    ])
      expect(tiles(label)).toBe(0);
    expect(report.selection).toEqual(report.comparison?.selection);
    for (const setup of [
      { ...initialSetup, mapSeed: 1 },
      { ...initialSetup, gameSeed: 2 },
      { ...initialSetup, mapSizeId: "MAPSIZE_TINY" },
      { ...initialSetup, aliveMajorPlayerIds: [1, 0] },
      { ...initialSetup, options: { ...initialSetup.options, game: { speed: 2 } } },
      {
        ...initialSetup,
        options: { ...initialSetup.options, player: [{ playerId: 0, options: { difficulty: 3 } }] },
      },
    ])
      expect(
        previewImpact({ ...b, request: { ...b.request, initialSetup: setup } }, a).comparison
      ).toBeUndefined();
    const reloaded = { ...b, request: { ...b.request, documentGeneration: 1 } };
    expect(previewImpact(reloaded, a).comparison).toBeUndefined();
    const overridden = (speed: number) => ({
      ...a,
      request: {
        ...a.request,
        initialSetup: { ...initialSetup, options: { ...initialSetup.options, game: { speed } } },
      },
    });
    expect(previewImpact(overridden(1), overridden(2)).comparison).toBeUndefined();
    const fields = new Map(b.grids);
    const land = [...fields.values()].find((f) => f.meta?.label === "Land and water")!;
    for (const changed of [
      { ...land, dims: { width: 60, height: 96 } },
      { ...land, field: { ...land.field, format: "f32" as const } },
    ]) {
      fields.set(land.layerKey, changed);
      expect(
        previewImpact({ ...b, grids: fields }, a).comparison?.fields.find(
          (row) => row.id === land.layerKey
        )?.changed
      ).toBeNull();
    }
    const shifted = { ...base, latitudeBounds: { ...base.latitudeBounds, topLatitude: 65 } };
    expect(
      previewImpact({ ...b, request: { ...b.request, canonicalConfig: shifted } }, a).comparison
    ).toBeUndefined();
  }, 60000);

  it("shows the resolved Standard operation inputs, not only the authored density knob", async () => {
    const canonicalConfig = getRecipeDefaultCanonicalConfig("standard");
    const before = await capture(
      { canonicalConfig, initialSetup: TEST_BROWSER_RUN_INITIAL_SETUP },
      1
    );
    const stage = "hydrology-hydrography";
    const config = canonicalConfig.config[stage];
    if (!config || typeof config !== "object" || !("knobs" in config))
      throw Error("Missing hydrology knobs");
    const after = await capture(
      {
        initialSetup: TEST_BROWSER_RUN_INITIAL_SETUP,
        canonicalConfig: {
          ...canonicalConfig,
          config: {
            ...canonicalConfig.config,
            [stage]: { ...config, knobs: { riverDensity: "dense" } },
          },
        },
      },
      2
    );
    const comparison = previewImpact(after, before).comparison;
    expect(comparison?.edits).toEqual([
      { path: stage + ".knobs.riverDensity", before: '"normal"', after: '"dense"' },
    ]);
    const inputs = comparison?.inputs.find((row) => row.step === stage + ".network");
    expect(JSON.parse(inputs!.resolved).projectRiverNetwork).toEqual({
      strategy: "discharge-percentiles",
      config: {
        minorPercentile: 0.78,
        majorPercentile: 0.91,
        minMinorDischarge: 0,
        minMajorDischarge: 0,
      },
    });
    expect(inputs?.edits).toEqual(
      expect.arrayContaining([
        { path: "projectRiverNetwork.config.minorPercentile", before: "0.85", after: "0.78" },
        { path: "projectRiverNetwork.config.majorPercentile", before: "0.95", after: "0.91" },
      ])
    );
  }, 120000);
});

describe("registered preview worker", () => {
  it("runs the admitted Heartlands plan once and returns the inspection with its raw layers", async () => {
    const draft = getRecipeDefaultCanonicalConfig("orison-heartlands");
    const document = { ...draft, config: { ...draft.config, sea: 0.6 } };
    const events = await runRecipeInWorker({ document });
    const definition = await mapCatalog.get(document.recipe).load();
    const program = definition.select(document).compile({
      ...TEST_BROWSER_RUN_INITIAL_SETUP,
      latitudeBounds: document.latitudeBounds,
    });
    const starts = events.filter((e) => e.type === "run.started");
    expect(starts).toHaveLength(1);
    expect(starts[0]?.planFingerprint).toBe(program.inspect().planFingerprint);
    expect(
      events.flatMap((event) =>
        event.type === "run.progress" && event.kind === "step.finish" ? [event.stepId] : []
      )
    ).toEqual(program.plan.nodes.map((node) => node.stepId));
    expect(
      events.some(
        (event) =>
          event.type === "viz.layer.upsert" && event.layer.dataTypeKey === "heartlands.sediment"
      )
    ).toBe(true);
    const finished = events.filter((event) => event.type === "run.finished");
    expect(finished).toHaveLength(1);
    expect(structuredClone(finished[0]?.inspection)?.defaultLensId).toBe("terrain");
  });

  it("rejects a document carrying a different recipe’s controls before running any step", async () => {
    const document = {
      ...getRecipeDefaultCanonicalConfig("standard"),
      recipe: "orison-heartlands",
    };
    expect(await runRecipeInWorker({ document })).toEqual([
      expect.objectContaining({ type: "run.error" }),
    ]);
  });

  it("cancels a pending product load without starting the plan", async () => {
    const run = runRecipeInWorker();
    workerModuleHarness.harness.onmessage?.({
      data: { type: "run.cancel", runToken: TEST_RUN_TOKEN, generation: 1 },
    });
    expect(await run).toEqual([expect.objectContaining({ type: "run.canceled" })]);
  });

  it("refuses an empty exact player roster instead of synthesizing identities", async () => {
    const events = await runRecipeInWorker({ aliveMajorPlayerIds: [] });
    expect(events).toContainEqual(
      expect.objectContaining({
        type: "run.error",
        message: `${TEST_MAP_SIZE.id} requires ${TEST_MAP_SIZE.minPlayers}–${TEST_MAP_SIZE.maxPlayers} major players`,
      })
    );
    expect(events).not.toContainEqual(expect.objectContaining({ type: "run.started" }));
  });

  it("reports execution rejection without publishing successful completion", async () => {
    const events = await runRecipeInWorker({
      document: { ...getRecipeDefaultCanonicalConfig("standard"), config: {} },
    });
    const terminalEvents = events.filter(
      (event) =>
        event.type === "run.finished" || event.type === "run.error" || event.type === "run.canceled"
    );

    expect(terminalEvents).toEqual([
      expect.objectContaining({
        type: "run.error",
        message: expect.stringMatching(/config|settings|recipe|envelope/i),
      }),
    ]);
  });

  it("keeps core balance layers visible with debug layers off", async () => {
    const privateDiagnostics = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const events = await runRecipeInWorker({
        failVizDataTypeKey: "foundation.mesh.sites",
      });
      const terminal = events.find(
        (event) =>
          event.type === "run.finished" ||
          event.type === "run.error" ||
          event.type === "run.canceled"
      );
      expect(terminal).toMatchObject({
        type: "run.finished",
        evidence: {
          source: "headless",
          unavailable: expect.arrayContaining(["generateOfficialDiscoveries"]),
        },
      });
      expect(terminal).not.toHaveProperty("inspection", expect.anything());
      const started = events.find((event) => event.type === "run.started");
      if (!started || started.type !== "run.started") {
        throw new Error("Browser execution emitted no run.started evidence.");
      }
      expect(events[0]).toBe(started);
      expect(started.runId).not.toBe(started.planFingerprint);

      const layers = events.filter(
        (event): event is Extract<BrowserRunEvent, { type: "viz.layer.upsert" }> => {
          return event.type === "viz.layer.upsert";
        }
      );
      const defaultVisibleDataTypeKeys = new Set(
        layers
          .filter((event) => visibilityOf(event.layer) === "default")
          .map((event) => event.layer.dataTypeKey)
      );
      expect([...defaultVisibleDataTypeKeys]).toEqual(
        expect.arrayContaining([
          "foundation.initialCrust.cellType",
          "foundation.initialCrust.cellAge",
          "foundation.initialCrust.cellBaseElevation",
          "foundation.plates.tileMovement",
          "ecology.featureSuitability.forest",
          "map.placement.engine.landMask",
        ])
      );

      const tileMotionLayers = layers.filter((event) => {
        return (
          event.layer.dataTypeKey === "foundation.plates.tileMovement" &&
          visibilityOf(event.layer) === "default"
        );
      });
      expect(tileMotionLayers.map((event) => event.layer.spaceId)).toEqual(
        expect.arrayContaining(["tile.hexOddQ"])
      );
      expect(
        tileMotionLayers.map((event) => `${event.layer.kind}:${event.layer.meta?.role ?? ""}`)
      ).toEqual(expect.arrayContaining(["gridFields:vector", "segments:arrows"]));

      const rawWorldMotionLayers = layers.filter(
        (event) => event.layer.dataTypeKey === "foundation.plateMotion.motion"
      );
      expect(rawWorldMotionLayers.length).toBeGreaterThan(0);
      expect(rawWorldMotionLayers.every((event) => visibilityOf(event.layer) === "debug")).toBe(
        true
      );

      const facetDiagnostics = privateDiagnostics.mock.calls
        .map(([message]) => String(message))
        .filter((message) => message.startsWith("[mapgen-studio:facet]"));
      expect(facetDiagnostics).toHaveLength(1);
      expect(facetDiagnostics[0]).toContain(`request=${TEST_RUN_TOKEN}@1`);
      expect(facetDiagnostics[0]).toContain("plan=");
      expect(facetDiagnostics[0]).toContain("viz.emit failed");
      expect(facetDiagnostics[0]).not.toContain("private worker sink detail");
    } finally {
      privateDiagnostics.mockRestore();
    }
  }, 240_000);
});
