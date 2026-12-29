import { describe, expect, it } from "bun:test";
import { admitMapSetup, createMapContext } from "@swooper/mapgen-core";
import { readArtifact } from "@swooper/mapgen-core/authoring";
import { MockAdapter } from "@civ7/adapter/testing";
import { Value } from "typebox/value";
import { getHexNeighborIndicesOddQ } from "@swooper/mapgen-core/lib/grid";
import {
  buildStepTestDependencies,
  publishTestArtifact,
  validateSchemaValueForTest,
  withMapContextExecutionForTest,
} from "@swooper/mapgen-core/testing";
import hydrology from "../../../../../../../../src/domain/hydrology/router.js";
import morphology from "../../../../../../../../src/domain/morphology/router.js";
import stage from "../../../../../../../../src/recipes/standard/stages/hydrology/hydrography/index.js";
import { NetworkStep } from "../../../../../../../../src/recipes/standard/stages/hydrology/hydrography/steps/network/step.js";
import { artifacts as waterArtifacts } from "../../../../../../../../src/domain/hydrology/modules/hydrography/artifacts/index.js";
import { artifacts as climateArtifacts } from "../../../../../../../../src/domain/hydrology/modules/climate/artifacts/index.js";
import { artifacts as landArtifacts } from "../../../../../../../../src/domain/morphology/modules/landforms/artifacts/index.js";
import { artifacts as erosionArtifacts } from "../../../../../../../../src/domain/morphology/modules/erosion/artifacts/index.js";
import {
  desertHugeRoot19,
  hugeRoot17,
  standardRoots37And39,
} from "../../../../../../../domains/hydrology/hydrography/ops/compute-basin-network/fixtures/retained-fixtures.js";
import { projectNetworkViz } from "../../../../../../../../src/recipes/standard/stages/hydrology/hydrography/steps/network/viz.js";

const ops = hydrology.hydrography.ops;
const terrainOps = morphology.erosion.ops;
const dimensions = { width: 9, height: 1 };
const setup = admitMapSetup({
  mapSeed: 42,
  dimensions,
  latitudeBounds: { topLatitude: 60, bottomLatitude: -60 },
});

function authored(riverDensity: "normal" | "dense" = "normal") {
  return {
    knobs: { riverDensity },
    projectRiverNetwork: structuredClone(ops.projectRiverNetwork.defaultConfig),
    terrainEvolution: {
      cycles: 0,
      computeChannelIncision: structuredClone(terrainOps.computeChannelIncision.defaultConfig),
    },
    water: {
      model: "certified-sill-spill" as const,
      computeLocalRunoff: structuredClone(ops.computeLocalRunoff.defaultConfig),
      computeDrainageBasins: structuredClone(ops.computeDrainageBasins.defaultConfig),
      computeBasinNetwork: structuredClone(ops.computeBasinNetwork.defaultConfig),
      classifyBasinRiverNetwork: structuredClone(ops.classifyBasinRiverNetwork.defaultConfig),
    },
  };
}
function compile(value: ReturnType<typeof authored>) {
  const admitted = validateSchemaValueForTest(stage.surfaceSchema, value, "/hydrology-hydrography");
  const { rawSteps } = stage.toInternal({ setup, stageConfig: admitted });
  return validateSchemaValueForTest(NetworkStep.contract.schema, rawSteps.network, "/network");
}
function forcing() {
  const elevation = Int16Array.of(-5, 8, 0, 3, 1, 7, 2, 16, 20);
  return {
    topography: {
      elevation,
      landMask: Uint8Array.of(0, 1, 1, 1, 1, 1, 1, 1, 1),
      externalWaterMask: Uint8Array.of(1, 0, 0, 0, 0, 0, 0, 0, 0),
      seaLevel: 0,
      bathymetry: new Int16Array(9),
    },
    climate: {
      precipitation: new Float32Array(9).fill(100),
      surfaceWetness: new Float32Array(9).fill(64 / 255),
      rainfallCodec: new Uint8Array(9).fill(100),
      potentialDemand: new Float32Array(9).fill(1),
      demandParameters: {
        tMinC: 0,
        tMaxC: 35,
        petBase: 18,
        petTemperatureWeight: 75,
        humidityDampening: 0.55,
      },
    },
  };
}
function execute(
  unsupported = false,
  retained?: ReturnType<typeof hugeRoot17>,
  corruptPlan = false,
  receivingHead = retained?.externalWaterHead ?? forcing().topography.seaLevel,
  evolution: {
    cycles?: number;
    unsupportedSolve?: number;
    corruptTopography?: boolean;
    submergedLand?: boolean;
    climate?: ReturnType<typeof forcing>["climate"];
  } = {}
) {
  const runDimensions = retained ? { width: retained.width, height: retained.height } : dimensions;
  const runSetup = admitMapSetup({ ...setup, dimensions: runDimensions });
  const context = createMapContext({ setup: runSetup, adapter: new MockAdapter(runDimensions) });
  const input = retained
      ? {
          topography: {
            elevation: Int16Array.from(retained.elevation),
            landMask: Uint8Array.from(retained.externalWaterMask, (external) => external ? 0 : 1),
            externalWaterMask: Uint8Array.from(retained.externalWaterMask),
            seaLevel: receivingHead,
            bathymetry: new Int16Array(retained.width * retained.height),
          },
          climate: {
            ...forcing().climate,
            precipitation: Float32Array.from(retained.precipitation),
            rainfallCodec: Uint8Array.from(retained.precipitation, value => Math.max(0, Math.min(200, Math.round(value)))),
            potentialDemand: Float32Array.from(retained.potentialDemand),
            surfaceWetness: new Float32Array(retained.width * retained.height),
          },
        }
      : forcing(),
    calls: string[] = [],
    runoffInputs: Parameters<typeof ops.computeLocalRunoff.run>[0][] = [],
    runoffConfigs: Parameters<typeof ops.computeLocalRunoff.run>[1][] = [],
    runoffOutputs: ReturnType<typeof ops.computeLocalRunoff.run>[] = [],
    networkInputs: Parameters<typeof ops.computeBasinNetwork.run>[0][] = [];
  if (evolution.climate) input.climate = evolution.climate;
  if (evolution.submergedLand) {
    input.topography.elevation[3] = -1;
    input.topography.elevation[4] = -2;
    input.climate.potentialDemand.fill(10000);
  }
  function record<A extends unknown[], R>(name: string, run: (...args: A) => R) {
    return (...args: A): R => {
      calls.push(name);
      return run(...args);
    };
  }
  const bindings: Parameters<typeof NetworkStep.run>[2] = {
    computeChannelIncision: record("computeChannelIncision", terrainOps.computeChannelIncision.run),
    computeChannelTopography: record("computeChannelTopography", (
      input: Parameters<typeof terrainOps.computeChannelTopography.run>[0],
      config: Parameters<typeof terrainOps.computeChannelTopography.run>[1]
    ) => {
      const result = terrainOps.computeChannelTopography.run(input, config);
      if (evolution.corruptTopography) result.topography.landMask[1] = 2;
      return result;
    }),
    projectRiverNetwork: record("projectRiverNetwork", ops.projectRiverNetwork.run),
    computeLocalRunoff: record("computeLocalRunoff", (
      input: Parameters<typeof ops.computeLocalRunoff.run>[0],
      config: Parameters<typeof ops.computeLocalRunoff.run>[1]
    ) => {
      runoffInputs.push(input);
      runoffConfigs.push(config);
      // Test-only prescribed supply keeps historical basin-law fixtures exact.
      // Non-retained tests exercise the current public annual-yield operation.
      const output = retained
        ? { runoff: Array.from(retained.localRunoff) }
        : ops.computeLocalRunoff.run(input, config);
      runoffOutputs.push(output);
      return output;
    }),
    computeDrainageBasins: record("computeDrainageBasins", ops.computeDrainageBasins.run),
    computeBasinNetwork: record(
      "computeBasinNetwork",
      (
        input: Parameters<typeof ops.computeBasinNetwork.run>[0],
        config: Parameters<typeof ops.computeBasinNetwork.run>[1]
      ): ReturnType<typeof ops.computeBasinNetwork.run> => {
        networkInputs.push(input);
        if (unsupported || networkInputs.length === evolution.unsupportedSolve)
          return {
            status: "no-stationary-solution" as const,
            witness: {
              kind: "persistent-surplus" as const,
              leafIds: [1],
              catchmentCells: [2],
              response: {
                state: "no-stationary-solution" as const,
                wetCells: [2],
                evaluatedLevels: {
                  lower: 0,
                  lowerInclusive: false,
                  upper: null,
                  upperInclusive: false,
                },
                unresolvedSurplus: 1,
                flux: {
                  incomingOverflow: 0,
                  dryRunoff: 0,
                  wetPrecipitation: 2,
                  wetDemand: 1,
                  balance: 1,
                },
              },
            },
          };
        const result = ops.computeBasinNetwork.run(input, config);
        if (corruptPlan && result.status === "supported") result.plan.waterSurface[2] = NaN;
        return result;
      }
    ),
    classifyBasinRiverNetwork: record(
      "classifyBasinRiverNetwork",
      ops.classifyBasinRiverNetwork.run
    ),
  };
  let failure: unknown;
  try {
    withMapContextExecutionForTest(context, (stepContext) => {
      publishTestArtifact(stepContext, landArtifacts.initialTopography, input.topography);
      publishTestArtifact(stepContext, erosionArtifacts.substrate, {
        erodibilityK: new Float32Array(runDimensions.width * runDimensions.height).fill(0.3),
        sedimentDepth: new Float32Array(runDimensions.width * runDimensions.height).fill(0.2),
      });
      publishTestArtifact(stepContext, climateArtifacts.baselineClimateField, input.climate);
      NetworkStep.run(
        stepContext,
        (() => {
          const selected = authored();
          selected.terrainEvolution.cycles = evolution.cycles ?? 0;
          return compile(selected);
        })(),
        bindings,
        buildStepTestDependencies(NetworkStep, stepContext)
      );
    });
  } catch (error) {
    failure = error;
  }
  return { context, calls, input, failure, networkInputs, runoffInputs, runoffConfigs, runoffOutputs };
}

describe("hydrology network authoring and dispatch", () => {
  it("composes retained geometry and prescribed historical supply at explicit heads with every finite source accounted", () => {
    // These are generated-geometry discriminators, not unmodified receipt
    // replay: the prescribed heads meet the finite sills at 25, 31 and 40.
    for (const { retained, head } of [
      { retained: hugeRoot17(), head: 25 },
      { retained: desertHugeRoot19(), head: 31 },
      { retained: standardRoots37And39(), head: 40 },
    ]) {
      const before = structuredClone(retained),
        result = execute(false, retained, false, head);
      expect(result.failure).toBeUndefined();
      const hydro = readArtifact(result.context, waterArtifacts.hydrography);
      const lake = readArtifact(result.context, waterArtifacts.lakePlan);
      const metadata = readArtifact(result.context, waterArtifacts.riverNetwork);
      if (lake.model !== "certified-sill-spill" || metadata.model !== "certified-sill-spill")
        throw new Error("Wrong model.");
      expect(hydro.runoff).toEqual(retained.localRunoff);
      expect(result.networkInputs).toHaveLength(1);
      expect(result.networkInputs[0]!.externalWaterHead).toBe(head);
      expect(result.networkInputs[0]!.localRunoff).toEqual(retained.localRunoff);
      expect(result.networkInputs[0]!.precipitation).toEqual(retained.precipitation);
      expect(result.networkInputs[0]!.potentialDemand).toEqual(retained.potentialDemand);
      expect(retained).toEqual(before);
      expect("certificates" in lake).toBe(false);
      expect(lake.waterSurface.every(Number.isFinite)).toBe(true);
      const networkInput = result.networkInputs[0]!, inputGeometry = networkInput.geometry;
      const finiteSources = Array.from(retained.externalWaterMask).flatMap((external, cell) => external ? [] : [cell]);
      const inputPartition = [...inputGeometry.catchmentCells, ...inputGeometry.externalCatchmentCells];
      expect(new Set(inputPartition).size).toBe(finiteSources.length);
      expect(inputPartition.sort((a, b) => a - b)).toEqual(finiteSources);
      const level = retained.height === 3 ? 24 : retained.height === 30 ? 30 : 40;
      const wetCells = Array.from(inputGeometry.catchmentCells).filter(cell => networkInput.elevation[cell]! < level).sort((a, b) => a - b);
      const sillPlateaus = new Set(inputGeometry.saddles.filter(saddle => saddle.elevation === level)
        .flatMap(saddle => [saddle.cellA, saddle.cellB])
        .filter(cell => networkInput.elevation[cell] === level)
        .map(cell => inputGeometry.plateauId[cell]));
      const junctionCells = finiteSources.filter(cell => networkInput.elevation[cell] === level && sillPlateaus.has(inputGeometry.plateauId[cell]));
      const members = new Set([...wetCells, ...junctionCells]);
      const catchmentCells = finiteSources.filter(source => {
        let cell = source;
        while (cell >= 0 && !networkInput.externalWaterMask[cell] && !members.has(cell)) cell = inputGeometry.rawReceiver[cell]!;
        return members.has(cell);
      });
      const externalSources = Array.from(inputGeometry.externalCatchmentCells).filter(cell => !catchmentCells.includes(cell));
      expect(lake.pools).toHaveLength(1);
      expect(lake.pools[0]!.catchmentCells).toEqual(catchmentCells);
      expect(lake.pools[0]!.wetCells).toEqual(wetCells);
      expect(lake.components[0]!.memberCells).toEqual([...members].sort((a, b) => a - b));
      expect(lake.components[0]!.junctionCells).toEqual(junctionCells);
      const finalPartition = [...catchmentCells, ...externalSources];
      expect(new Set(finalPartition).size).toBe(finiteSources.length);
      expect(finalPartition.sort((a, b) => a - b)).toEqual(finiteSources);
      for (let cell = 0; cell < retained.elevation.length; cell++) {
        if (retained.externalWaterMask[cell]) expect(lake.waterSurface[cell]).toBe(head);
        if (retained.elevation[cell] === 1000) {
          expect(retained.externalWaterMask[cell]).toBe(0);
          expect([hydro.runoff[cell], result.input.climate.precipitation[cell], result.input.climate.potentialDemand[cell]]).toEqual([0, 0, 0]);
        }
      }
      const viz = projectNetworkViz(
        { hydrography: hydro, lakePlan: lake, riverNetwork: metadata },
        { width: retained.width, height: retained.height }
      );
      const residualLayer = viz.find(
        (layer) => layer.dataTypeKey === "hydrology.hydrography.unresolvedResidual"
      )!;
      expect(residualLayer.field.format).toBe("f32");
      for (let cell = 0; cell < lake.lakeMask.length; cell++)
        expect(residualLayer.field.values[cell]).toBe(
          Math.fround(
            lake.components.find((component) => component.anchorCell === cell)
              ?.unresolvedResidual ?? 0
          )
        );
      expect(
        viz.find((layer) => layer.dataTypeKey === "hydrology.hydrography.componentId")!.field.values
      ).toBe(lake.componentId);
      if (retained.height === 3) {
        expect(lake.bodies[0]!.wetCells).toEqual([43]);
        expect(lake.waterSurface[43]).toBe(24);
        const receiver = inputGeometry.rawReceiver[254]!;
        expect(getHexNeighborIndicesOddQ(254 % retained.width, Math.floor(254 / retained.width), retained.width, retained.height)).toContain(receiver);
        expect(networkInput.externalWaterMask[receiver]).toBe(1);
        expect(head).toBeLessThanOrEqual(networkInput.elevation[254]!);
        expect(hydro.flowDir[254]).toBe(receiver);
        expect(externalSources).toContain(254);
        const inputFlux = (wet: number[]) => {
          const dryRunoff = catchmentCells.filter(cell => !wet.includes(cell)).reduce((sum, cell) => sum + networkInput.localRunoff[cell]!, 0);
          const wetPrecipitation = wet.reduce((sum, cell) => sum + networkInput.precipitation[cell]!, 0);
          const wetDemand = wet.reduce((sum, cell) => sum + networkInput.potentialDemand[cell]!, 0);
          return { incomingOverflow: 0, dryRunoff, wetPrecipitation, wetDemand, balance: dryRunoff + wetPrecipitation - wetDemand };
        };
        const beforeFlux = inputFlux(wetCells), cohortCells = catchmentCells.filter(cell => networkInput.elevation[cell] === level);
        const afterFlux = inputFlux([...wetCells, ...cohortCells]);
        expect(lake.pools[0]!.flux).toEqual(beforeFlux);
        expect(lake.conservation.unresolvedResidual).toBe(beforeFlux.balance);
        expect(Math.abs(14.902249320942005 - beforeFlux.balance - networkInput.localRunoff[254]!)).toBeLessThanOrEqual(
          lake.conservation.roundoffBound
        );
        const closure = lake.pools[0]!.closure;
        if (closure?.resolution !== "shoreline-quantization") throw new Error("Missing Huge quantized closure.");
        expect(cohortCells).toEqual([149]);
        expect(closure.cohortCells).toEqual(cohortCells);
        expect(closure.before).toEqual(beforeFlux);
        expect(closure.after).toEqual(afterFlux);
        expect(closure.before.balance).toBeGreaterThan(0);
        expect(closure.after.balance).toBeLessThan(0);
        expect(hydro.terminalType[43]).toBe(3);
        expect(metadata.mouthType[149]).toBe(2);
      } else if (retained.height === 30) {
        expect(lake.plannedLakeTileCount).toBe(14);
        expect(lake.pools[0]!.level).toBe(30);
        expect(Math.abs(lake.conservation.unresolvedResidual - 3.2292057291665515)).toBeLessThanOrEqual(
          lake.conservation.roundoffBound
        );
        const flux = lake.pools[0]!.flux;
        expect(flux.incomingOverflow).toBe(0);
        expect(flux.wetPrecipitation).toBe(749);
        expect(flux.wetDemand).toBe(1930.1474609375);
        expect(Math.abs(flux.dryRunoff - 1184.3766666666666)).toBeLessThanOrEqual(lake.conservation.roundoffBound);
        expect(flux.balance).toBe(flux.dryRunoff + flux.wetPrecipitation - flux.wetDemand);
      } else {
        const fluxRoundoffBound = lake.conservation.roundoffBound;
        expect(Math.abs(
          lake.transfers.find((edge) => edge.cellA === 228 && edge.cellB === 312)!.signedDischarge + 5.586530981337614
        )).toBeLessThanOrEqual(fluxRoundoffBound);
        expect(lake.bodies.find((body) => body.wetCells.includes(228))!.outflow).toBe(0);
        expect(hydro.flowDir[312]).toBe(228);
        expect(Math.abs(hydro.discharge[312]! - 5.586530981337614)).toBeLessThanOrEqual(fluxRoundoffBound);
        expect(hydro.flowDir[396]).toBe(395);
        expect(Math.abs(hydro.discharge[396]! - 1.7170643127800531)).toBeLessThanOrEqual(fluxRoundoffBound);
        expect(metadata.upstreamArea[312]).toBe(catchmentCells.length);
        expect(metadata.mouthType[312]).toBe(2);
        expect(metadata.mouthBodyId[312]).toBe(lake.bodyId[228]);
        expect(metadata.mouthType[396]).toBe(1);
      }
      const zeroHead = execute(false, retained, false, 0);
      expect(zeroHead.failure).toBeUndefined();
      const zeroHeadHydro = readArtifact(zeroHead.context, waterArtifacts.hydrography);
      const zeroHeadLake = readArtifact(zeroHead.context, waterArtifacts.lakePlan);
      expect(zeroHeadHydro.runoff).toEqual(retained.localRunoff);
      expect(zeroHead.networkInputs[0]!.potentialDemand).toEqual(retained.potentialDemand);
      const zeroInput = zeroHead.networkInputs[0]!;
      // Desert still closes at the preceding ground cohort; the other fixed
      // footprints need not differ merely because the receiving head differs.
      const zeroLevel = retained.height === 30
        ? Math.max(...wetCells.map(cell => networkInput.elevation[cell]!)) : level;
      const zeroWetCells = Array.from(zeroInput.geometry.catchmentCells)
        .filter(cell => zeroInput.elevation[cell]! < zeroLevel).sort((a, b) => a - b);
      expect(zeroHeadLake.pools).toHaveLength(1);
      expect(zeroHeadLake.pools[0]!.level).toBe(zeroLevel);
      expect(zeroHeadLake.pools[0]!.wetCells).toEqual(zeroWetCells);
      expect(zeroHeadLake.plannedLakeTileCount).toBe(zeroWetCells.length);
      if (retained.height === 30) expect(zeroHeadLake.plannedLakeTileCount).toBe(6);
      expect(zeroHeadLake.pools).not.toEqual(lake.pools);
    }
  });

  it("rejects a contradictory cross-product before the first publication", () => {
    const result = execute(false, undefined, true);
    expect(result.failure).toBeDefined();
    for (const artifact of [
      erosionArtifacts.topography,
      waterArtifacts.hydrography,
      waterArtifacts.lakePlan,
      waterArtifacts.riverNetwork,
    ])
      expect(() => readArtifact(result.context, artifact)).toThrow();
  });
  it("rejects inactive public controls and forwards only the selected authored envelopes", () => {
    const selected = authored();
    if (selected.water.model !== "certified-sill-spill") throw new Error("Wrong fixture branch.");
    const compiled = compile(selected);
    expect(compiled.computeLocalRunoff).toEqual({ strategy: "annual-water-yield", config: {} });
    expect(compiled.computeLocalRunoff).toEqual(selected.water.computeLocalRunoff);
    for (const computeLocalRunoff of [
      { strategy: "precipitation-attributed", config: {} },
      { strategy: "annual-water-yield", config: { infiltrationFraction: 0.37 } },
      { strategy: "annual-water-yield", config: { humidityDampening: 0.22 } },
    ]) {
      expect(Value.Check(stage.surfaceSchema, {
        ...selected,
        water: { ...selected.water, computeLocalRunoff },
      })).toBe(false);
      expect(Value.Check(NetworkStep.contract.schema, {
        ...compiled,
        computeLocalRunoff,
      })).toBe(false);
    }
    expect(Object.keys(compiled).sort()).toEqual(["classifyBasinRiverNetwork", "computeBasinNetwork", "computeChannelIncision", "computeChannelTopography", "computeDrainageBasins", "computeLocalRunoff", "projectRiverNetwork", "terrainEvolution"]);
    expect(
      Value.Check(stage.surfaceSchema, {
        ...selected,
        water: { ...selected.water, lakeiness: "few" },
      })
    ).toBe(false);
    expect(
      Value.Check(stage.surfaceSchema, {
        ...selected,
        water: { ...selected.water, accumulateDischarge: { strategy: "topological-runoff", config: {} } },
      })
    ).toBe(false);
    expect(
      Value.Check(stage.surfaceSchema, {
        ...selected,
        knobs: { riverDensity: "normal", lakeiness: "normal" },
        rivers: {},
      })
    ).toBe(false);
  });

  it("preserves relative river density without introducing water-footprint quotas", () => {
    const neutral = authored();
    neutral.projectRiverNetwork.config.minorPercentile = 0.86;
    neutral.projectRiverNetwork.config.majorPercentile = 0.96;
    const normal = compile(neutral);
    const dense = compile({ ...neutral, knobs: { riverDensity: "dense" } });
    expect(normal.projectRiverNetwork.config.minorPercentile).toBe(0.86);
    expect(normal.projectRiverNetwork.config.majorPercentile).toBe(0.96);
    expect(dense.projectRiverNetwork.config.minorPercentile).toBeCloseTo(0.79);
    expect(dense.projectRiverNetwork.config.majorPercentile).toBeCloseTo(0.92);
    expect(dense.computeBasinNetwork).toEqual(normal.computeBasinNetwork);
  });

  it("strictly rejects retired models, private selectors, strategies and old water controls", () => {
    const selected = authored();
    for (const water of [
      { ...selected.water, model: "legacy-sink-budget" },
      { ...selected.water, model: "unknown-model" },
      { ...selected.water, planLakes: { strategy: "sink-discharge-budget", config: {} } },
      { ...selected.water, computeBasinNetwork: { strategy: "sink-discharge-budget", config: {} } },
      { ...selected.water, computeDrainageBasins: { strategy: "priority-flood", config: {} } },
    ]) expect(Value.Check(stage.surfaceSchema, { ...selected, water })).toBe(false);
    const config = compile(selected);
    expect(Value.Check(NetworkStep.contract.schema, { ...config, model: "certified-sill-spill" })).toBe(false);
    expect(Value.Check(NetworkStep.contract.schema, { ...config, planLakes: {} })).toBe(false);
  });

  it("executes only the certified operations and publishes one consistent preserved-ground generation", () => {
    const result = execute();
    expect(result.failure).toBeUndefined();
    expect(result.calls).toEqual([
      "computeLocalRunoff",
      "computeChannelTopography",
      "computeDrainageBasins",
      "computeBasinNetwork",
      "projectRiverNetwork",
      "classifyBasinRiverNetwork",
    ]);
    const hydro = readArtifact(result.context, waterArtifacts.hydrography);
    const lake = readArtifact(result.context, waterArtifacts.lakePlan);
    const river = readArtifact(result.context, waterArtifacts.riverNetwork);
    expect(hydro.model).toBe("certified-sill-spill");
    expect(lake.model).toBe(hydro.model);
    expect(river.model).toBe(hydro.model);
    if (lake.model !== "certified-sill-spill") throw new Error("Wrong published model.");
    expect(lake.plannedLakeTileCount).toBeGreaterThan(0);
    expect(Array.isArray(hydro.runoff)).toBe(true);
    expect("routingElevation" in hydro).toBe(false);
    for (let cell = 0; cell < 9; cell++) {
      if (lake.lakeMask[cell]) {
        expect(hydro.riverClass[cell]).toBe(0);
        expect(hydro.discharge[cell]).toBe(0);
      } else expect(lake.waterSurface[cell]).toBe(result.input.topography.externalWaterMask[cell] ? result.input.topography.seaLevel : result.input.topography.elevation[cell]);
    }
    expect(result.input.topography).toEqual(forcing().topography);
    expect(readArtifact(result.context, erosionArtifacts.topography)).toEqual(result.input.topography);
  });

  it("retains unsupported evidence and publishes none of the physical products or later classifications", () => {
    const result = execute(true);
    expect(String(result.failure)).toContain("persistent-surplus");
    expect(result.calls).toEqual([
      "computeLocalRunoff",
      "computeChannelTopography",
      "computeDrainageBasins",
      "computeBasinNetwork",
    ]);
    for (const artifact of [
      erosionArtifacts.topography,
      waterArtifacts.hydrography,
      waterArtifacts.lakePlan,
      waterArtifacts.riverNetwork,
    ])
      expect(() => readArtifact(result.context, artifact)).toThrow();
  });

  it("re-solves each precise cycle and classifies only the once-sealed final ground", () => {
    const result = execute(false, undefined, false, 0, { cycles: 2 });
    expect(result.failure).toBeUndefined();
    expect(result.calls).toEqual([
      "computeLocalRunoff", "computeDrainageBasins", "computeBasinNetwork", "computeChannelIncision",
      "computeDrainageBasins", "computeBasinNetwork", "computeChannelIncision",
      "computeChannelTopography", "computeDrainageBasins", "computeBasinNetwork",
      "projectRiverNetwork", "classifyBasinRiverNetwork",
    ]);
    expect(result.networkInputs).toHaveLength(3);
    expect(result.networkInputs[0]!.elevation).toEqual(Array.from(result.input.topography.elevation));
    expect(result.networkInputs[1]!.elevation.some((height) => !Number.isInteger(height))).toBe(true);
    const final = readArtifact(result.context, erosionArtifacts.topography);
    expect(result.networkInputs[2]!.elevation).toEqual(Array.from(final.elevation));
    expect(final.elevation).not.toEqual(result.input.topography.elevation);
    expect(final.landMask).toEqual(result.input.topography.landMask);
    expect(final.externalWaterMask).toEqual(result.input.topography.externalWaterMask);
    expect(final.bathymetry).toEqual(result.input.topography.bathymetry);
    for (const input of result.networkInputs) {
      expect(input.precipitation).toBe(result.input.climate.precipitation);
      expect(input.potentialDemand).toBe(result.input.climate.potentialDemand);
      expect(input.localRunoff).toBe(result.networkInputs[0]!.localRunoff);
    }
    const lake = readArtifact(result.context, waterArtifacts.lakePlan);
    const hydro = readArtifact(result.context, waterArtifacts.hydrography);
    for (let cell = 0; cell < final.elevation.length; cell++)
      if (hydro.exposedLandMask[cell] === 1) expect(lake.waterSurface[cell]).toBe(final.elevation[cell]);
    expect(result.input.topography).toEqual(forcing().topography);
  });

  it("binds exact same-vintage baseline precipitation and demand once and forwards annual yield to every solve", () => {
    const climate = {
      ...forcing().climate,
      precipitation: Float32Array.of(3, 3, 12, 300.125, 80.5, 100, 60, 90, 200.25),
      potentialDemand: Float32Array.of(4, 4, 5, 15, 20, 0, 120, 60, 250),
      surfaceWetness: Float32Array.of(0, 1, 0.25, 0.5, 0.75, 1, 0, 0.5, 1),
    };
    const heldClimate = structuredClone(climate);
    const result = execute(false, undefined, false, 0, { cycles: 2, climate });
    expect(result.failure).toBeUndefined();
    expect(result.runoffInputs).toHaveLength(1);
    expect(result.runoffOutputs).toHaveLength(1);
    expect(result.runoffConfigs).toEqual([{ strategy: "annual-water-yield", config: {} }]);
    const runoffInput = result.runoffInputs[0]!;
    expect(Object.keys(runoffInput).sort()).toEqual([
      "externalWaterMask", "height", "potentialDemand", "precipitation", "width",
    ]);
    expect(runoffInput.precipitation).toBe(climate.precipitation);
    expect(runoffInput.potentialDemand).toBe(climate.potentialDemand);
    expect(runoffInput.externalWaterMask).toBe(result.input.topography.externalWaterMask);
    expect({ width: runoffInput.width, height: runoffInput.height }).toEqual(dimensions);
    const { runoff } = result.runoffOutputs[0]!;
    expect(Array.isArray(runoff)).toBe(true);
    expect(runoff[0]).toBe(0);
    expect(runoff[1]).toBeCloseTo(0.6, 15);
    expect(runoff[5]).toBe(climate.precipitation[5]);
    expect(result.networkInputs).toHaveLength(3);
    for (const input of result.networkInputs) {
      expect(input.precipitation).toBe(climate.precipitation);
      expect(input.potentialDemand).toBe(climate.potentialDemand);
      expect(input.localRunoff).toBe(runoff);
    }
    expect(readArtifact(result.context, waterArtifacts.hydrography).runoff).toBe(runoff);
    expect(climate).toEqual(heldClimate);
  });

  it("refuses unsupported intermediate or final solves before publishing any final product", () => {
    for (const unsupportedSolve of [2, 3]) {
      const result = execute(false, undefined, false, 0, { cycles: 2, unsupportedSolve });
      expect(String(result.failure)).toContain("persistent-surplus");
      expect(result.networkInputs).toHaveLength(unsupportedSolve);
      expect(result.calls).not.toContain("projectRiverNetwork");
      for (const artifact of [erosionArtifacts.topography, waterArtifacts.hydrography, waterArtifacts.lakePlan, waterArtifacts.riverNetwork])
        expect(() => readArtifact(result.context, artifact)).toThrow();
    }
  });

  it("preserves initially submerged land when finite storage resolves it as exposed ground", () => {
    const result = execute(false, undefined, false, 0, { cycles: 2, submergedLand: true });
    expect(result.failure).toBeUndefined();
    expect(result.networkInputs).toHaveLength(3);
    const final = readArtifact(result.context, erosionArtifacts.topography);
    const hydro = readArtifact(result.context, waterArtifacts.hydrography);
    expect(result.input.topography.landMask[3]).toBe(1);
    expect(hydro.exposedLandMask[3]).toBe(1);
    expect(hydro.discharge[3]).toBeGreaterThan(0);
    expect(final.elevation[3]).toBe(-1);
    expect(final.elevation[4]).toBe(-2);
    for (const input of result.networkInputs) {
      expect(input.elevation[3]).toBe(-1);
      expect(input.elevation[4]).toBe(-2);
    }
  });

  it("admits final topography with the whole physical group before first publication", () => {
    const result = execute(false, undefined, false, 0, { corruptTopography: true });
    expect(String(result.failure)).toContain("Invalid topography");
    for (const artifact of [erosionArtifacts.topography, waterArtifacts.hydrography, waterArtifacts.lakePlan, waterArtifacts.riverNetwork])
      expect(() => readArtifact(result.context, artifact)).toThrow();
  });
});
