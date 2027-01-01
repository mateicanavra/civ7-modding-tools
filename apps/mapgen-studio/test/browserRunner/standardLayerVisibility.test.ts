import { mapCatalog } from "@civ7/mapgen-catalog";
import { describe, expect, it, vi } from "vitest";
import type {
  BrowserRunEvent,
  BrowserRunnerInputs,
  BrowserRunRequest,
} from "@/browser-runner/protocol";
import { getRecipeDefaultCanonicalConfig } from "@/features/configAuthoring/canonicalConfig";
import { TEST_BROWSER_RUN_INITIAL_SETUP } from "../setup";

type WorkerHarness = {
  events: BrowserRunEvent[];
  postMessage(event: BrowserRunEvent): void;
  onmessage: ((ev: { data: BrowserRunRequest }) => void) | null;
};

type WorkerHarnessOptions = Readonly<{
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
      initialSetup: {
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
        message: expect.stringContaining('Initial setup at "/initialSetup" is invalid'),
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
