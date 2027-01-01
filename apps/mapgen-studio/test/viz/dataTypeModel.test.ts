import { createMapHeadlessAdapter, mapCatalog } from "@civ7/mapgen-catalog";
import { describe, expect, it } from "vitest";
import type { BrowserRunEvent } from "@/browser-runner/protocol";
import { createWorkerTraceSink } from "@/browser-runner/worker-trace-sink";
import { createWorkerVizFacetSink } from "@/browser-runner/worker-viz-facet-sink";
import { buildStepDataTypeModel } from "@/features/viz/dataTypeModel";
import type { VizLayerEntryV2 } from "@/features/viz/model";
import { TEST_BROWSER_RUN_INITIAL_SETUP, TEST_MAP_SIZE } from "../setup";

const { width: TEST_WIDTH, height: TEST_HEIGHT } = TEST_MAP_SIZE.dimensions;

describe("buildStepDataTypeModel", () => {
  it("groups layers by data type (dataTypeKey) and render mode (kind + role)", () => {
    const stepId = "mod-swooper-maps.standard.ecology.assign-biomes";

    const layers: VizLayerEntryV2[] = [
      {
        kind: "grid",
        layerKey: `${stepId}::heightfield::tile.hexOddR::grid::f32`,
        dataTypeKey: "heightfield",
        variantKey: "f32",
        stepId,
        stageId: "ecology",
        stepIndex: 0,
        spaceId: "tile.hexOddR",
        dims: TEST_MAP_SIZE.dimensions,
        field: { format: "f32", data: { kind: "path", path: "height/f32" } },
        bounds: [0, 0, TEST_WIDTH, TEST_HEIGHT],
        meta: { label: "Elevation" },
      },
      {
        kind: "grid",
        layerKey: `${stepId}::heightfield::tile.hexOddR::grid::u8`,
        dataTypeKey: "heightfield",
        variantKey: "u8",
        stepId,
        stageId: "ecology",
        stepIndex: 0,
        spaceId: "tile.hexOddR",
        dims: TEST_MAP_SIZE.dimensions,
        field: { format: "u8", data: { kind: "path", path: "height/u8" } },
        bounds: [0, 0, TEST_WIDTH, TEST_HEIGHT],
        meta: { visibility: "debug" },
      },
      {
        kind: "points",
        layerKey: `${stepId}::hotspots::world.xy::points:gradient`,
        dataTypeKey: "hotspots",
        stepId,
        stageId: "ecology",
        stepIndex: 0,
        spaceId: "world.xy",
        count: 2,
        positions: { kind: "path", path: "hotspots/positions" },
        values: { format: "f32", data: { kind: "path", path: "hotspots/gradient" } },
        bounds: [0, 0, TEST_WIDTH, TEST_HEIGHT],
        meta: { role: "gradient", label: "Hotspots" },
      },
      {
        kind: "points",
        layerKey: `${stepId}::hotspots::world.xy::points:clamped`,
        dataTypeKey: "hotspots",
        stepId,
        stageId: "ecology",
        stepIndex: 0,
        spaceId: "world.xy",
        count: 2,
        positions: { kind: "path", path: "hotspots/positions" },
        values: { format: "f32", data: { kind: "path", path: "hotspots/clamped" } },
        bounds: [0, 0, TEST_WIDTH, TEST_HEIGHT],
        meta: { role: "clamped" },
      },
    ];

    const model = buildStepDataTypeModel({ layers }, stepId);
    expect(model.stepId).toBe(stepId);
    expect(model.dataTypes.map((dt) => dt.dataTypeId)).toEqual(["heightfield", "hotspots"]);

    const heightfield = model.dataTypes.find((dt) => dt.dataTypeId === "heightfield")!;
    expect(heightfield.label).toBe("Elevation");
    expect(heightfield.visibility).toBe("default");
    expect(heightfield.spaces.map((p) => p.spaceId)).toEqual(["tile.hexOddR"]);
    expect(heightfield.spaces[0]?.renderModes.map((rm) => rm.renderModeId)).toEqual(["grid"]);
    expect(heightfield.spaces[0]?.renderModes[0]?.variants.map((v) => v.variantId)).toEqual([
      "f32",
    ]);

    const hotspots = model.dataTypes.find((dt) => dt.dataTypeId === "hotspots")!;
    expect(hotspots.spaces.map((p) => p.spaceId)).toEqual(["world.xy"]);
    expect(hotspots.spaces[0]?.renderModes.map((rm) => rm.renderModeId)).toEqual([
      "points:gradient",
      "points:clamped",
    ]);

    const modelWithDebug = buildStepDataTypeModel({ layers }, stepId, { includeDebug: true });
    const heightfieldWithDebug = modelWithDebug.dataTypes.find(
      (dt) => dt.dataTypeId === "heightfield"
    )!;
    expect(
      heightfieldWithDebug.spaces[0]?.renderModes[0]?.variants.map((v) => v.variantId)
    ).toEqual(["f32", "u8"]);
  });

  it("keeps river evidence layers inspectable while hiding metadata diagnostics by default", () => {
    const stepId = "mod-swooper-maps.standard.map-rivers.plot-rivers";
    const layer = (
      dataTypeKey: string,
      visibility: "default" | "debug",
      role: string | undefined = undefined
    ): VizLayerEntryV2 => ({
      kind: "grid",
      layerKey: `${stepId}::${dataTypeKey}::tile.hexOddQ::grid`,
      dataTypeKey,
      stepId,
      stageId: "map-rivers",
      stepIndex: 0,
      spaceId: "tile.hexOddQ",
      dims: TEST_MAP_SIZE.dimensions,
      field: { format: "u8", data: { kind: "path", path: `${dataTypeKey}.u8` } },
      bounds: [0, 0, TEST_WIDTH, TEST_HEIGHT],
      meta: { visibility, ...(role === undefined ? {} : { role }) },
    });

    const layers = [
      layer("map.rivers.projectedRiverMask", "default", "projection"),
      layer("map.rivers.plannedMinorRiverMask", "default", "physics"),
      layer("map.rivers.plannedMajorRiverMask", "default", "physics"),
      layer("map.rivers.engineRiverMask", "default", "engine"),
      layer("map.rivers.engineNavigableRiverMetadataMask", "debug", "engine"),
      layer("map.rivers.riverMismatchMask", "debug"),
      layer("map.rivers.engineMinorRiverMask", "debug", "engine"),
    ];

    const defaultModel = buildStepDataTypeModel({ layers }, stepId);
    expect(defaultModel.dataTypes.map((dt) => dt.dataTypeId)).toEqual([
      "map.rivers.projectedRiverMask",
      "map.rivers.plannedMinorRiverMask",
      "map.rivers.plannedMajorRiverMask",
      "map.rivers.engineRiverMask",
    ]);
    expect(defaultModel.dataTypes.map((dt) => dt.visibility)).toEqual([
      "default",
      "default",
      "default",
      "default",
    ]);

    const debugModel = buildStepDataTypeModel({ layers }, stepId, { includeDebug: true });
    expect(debugModel.dataTypes.map((dt) => dt.dataTypeId)).toEqual([
      "map.rivers.projectedRiverMask",
      "map.rivers.plannedMinorRiverMask",
      "map.rivers.plannedMajorRiverMask",
      "map.rivers.engineRiverMask",
      "map.rivers.engineNavigableRiverMetadataMask",
      "map.rivers.riverMismatchMask",
      "map.rivers.engineMinorRiverMask",
    ]);

    const byId = new Map(debugModel.dataTypes.map((dt) => [dt.dataTypeId, dt]));
    expect(byId.get("map.rivers.projectedRiverMask")?.spaces[0]?.renderModes[0]?.renderModeId).toBe(
      "grid:projection"
    );
    expect(
      byId.get("map.rivers.plannedMinorRiverMask")?.spaces[0]?.renderModes[0]?.renderModeId
    ).toBe("grid:physics");
    expect(
      byId.get("map.rivers.plannedMajorRiverMask")?.spaces[0]?.renderModes[0]?.renderModeId
    ).toBe("grid:physics");
    expect(byId.get("map.rivers.engineRiverMask")?.spaces[0]?.renderModes[0]?.renderModeId).toBe(
      "grid:engine"
    );
    expect(byId.get("map.rivers.engineNavigableRiverMetadataMask")?.visibility).toBe("debug");
    expect(byId.get("map.rivers.riverMismatchMask")?.visibility).toBe("debug");
    expect(byId.get("map.rivers.engineMinorRiverMask")?.visibility).toBe("debug");
  });

  it("builds the river step model from actual standard recipe Studio emissions", async () => {
    const stepId = "mod-swooper-maps.standard.map-rivers.plot-rivers";
    const draft = mapCatalog.choice("swooper-earthlike");
    const definition = await mapCatalog.get(draft.recipe).load();
    const selected = definition.select(draft);
    const facts = { ...TEST_BROWSER_RUN_INITIAL_SETUP, latitudeBounds: draft.latitudeBounds };
    const program = selected.compile(facts);
    const verboseSteps = Object.fromEntries(
      program.plan.nodes.map((node) => [node.stepId, "verbose"] as const)
    );
    const adapter = createMapHeadlessAdapter(facts);
    const events: BrowserRunEvent[] = [];
    const post = (event: BrowserRunEvent): void => {
      events.push(event);
    };

    await program.runAsync(adapter, {
      trace: {
        config: { steps: verboseSteps },
        sink: createWorkerTraceSink({
          runToken: "studio-river-model-test",
          generation: 1,
          post,
        }),
      },
      facets: {
        viz: createWorkerVizFacetSink({
          runToken: "studio-river-model-test",
          generation: 1,
          post,
        }),
      },
      log: () => {},
    });

    const layers = events.flatMap((event) =>
      event.type === "viz.layer.upsert" ? [event.layer] : []
    );
    const defaultModel = buildStepDataTypeModel({ layers }, stepId);
    expect(defaultModel.dataTypes.map((dt) => dt.dataTypeId)).toEqual([
      "map.rivers.riverClass",
      "map.rivers.projectedRiverMask",
      "map.rivers.plannedMinorRiverMask",
      "map.rivers.plannedMajorRiverMask",
      "map.rivers.engineRiverMask",
    ]);

    const debugModel = buildStepDataTypeModel({ layers }, stepId, { includeDebug: true });
    expect(debugModel.dataTypes.map((dt) => dt.dataTypeId)).toEqual([
      "map.rivers.riverClass",
      "map.rivers.discharge",
      "map.rivers.projectedRiverMask",
      "map.rivers.plannedMinorRiverMask",
      "map.rivers.plannedMajorRiverMask",
      "map.rivers.engineRiverMask",
      "map.rivers.engineNavigableRiverMetadataMask",
      "map.rivers.riverMismatchMask",
      "map.rivers.engineMinorRiverMask",
      "morphology.topography.landMask",
    ]);

    const byId = new Map(debugModel.dataTypes.map((dt) => [dt.dataTypeId, dt]));
    expect(byId.get("map.rivers.projectedRiverMask")?.spaces[0]?.renderModes[0]?.renderModeId).toBe(
      "grid:projection"
    );
    expect(
      byId.get("map.rivers.plannedMinorRiverMask")?.spaces[0]?.renderModes[0]?.renderModeId
    ).toBe("grid:physics");
    expect(
      byId.get("map.rivers.plannedMajorRiverMask")?.spaces[0]?.renderModes[0]?.renderModeId
    ).toBe("grid:physics");
    expect(byId.get("map.rivers.engineRiverMask")?.spaces[0]?.renderModes[0]?.renderModeId).toBe(
      "grid:engine"
    );
    expect(byId.get("map.rivers.engineNavigableRiverMetadataMask")?.visibility).toBe("debug");
    expect(byId.get("map.rivers.riverMismatchMask")?.visibility).toBe("debug");
    expect(byId.get("map.rivers.engineMinorRiverMask")?.visibility).toBe("debug");
    expect(
      byId.get("morphology.topography.landMask")?.spaces[0]?.renderModes[0]?.renderModeId
    ).toBe("grid:physics");
  });
});
