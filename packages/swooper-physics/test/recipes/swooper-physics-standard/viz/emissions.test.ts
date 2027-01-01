import { describe, expect, it } from "bun:test";
import type { StepFacetSinks } from "@civ7/mapgen-core";
import { readArtifact } from "@civ7/mapgen-core/authoring";
import type { VizLayerMeta, VizProjection } from "@civ7/mapgen-viz";
import { artifacts as climateArtifacts } from "../../../../src/domain/hydrology/modules/climate/artifacts/index.js";

import { createStandardRecipeTestConfig, runStandardRecipeTestMap } from "../fixtures/standard-recipe.js";
import { TEST_MAP_SEED, TEST_MAP_SIZE } from "../../../setup.js";

describe("standard pipeline viz emissions", () => {
  it("emits expected dataTypeKeys across stages", () => {
    const seenLayers = new Set<string>();
    const captureViz: NonNullable<StepFacetSinks["viz"]> = (projections) => {
      for (const projection of projections) seenLayers.add(projection.dataTypeKey);
    };

    runStandardRecipeTestMap({ execution: { facets: { viz: captureViz } } });

    // Regression guard: never encode temporal slices into `dataTypeKey`.
    // Those should be `variantKey` instead (e.g. `era:<n>`), so the UI can
    // declutter by default while preserving depth behind a debug toggle.
    const explodedHistoryKeys = [...seenLayers].filter((key) =>
      /^foundation\.tectonicHistory\.era\d+\./.test(key)
    );
    expect(explodedHistoryKeys).toEqual([]);

    const expected = [
      "foundation.plates.tilePlateId",
      "foundation.tectonics.boundaryType",
      "morphology.geomorphology.elevationDelta",
      "morphology.topography.elevation",
      "morphology.shelf.shelfMask",
      "morphology.shelf.breakDepth",
      "morphology.substrate.sedimentDepth",
      "map.morphology.coasts.waterClass",
      "map.morphology.coasts.sourceCoastMask",
      "map.morphology.coasts.coastRingMask",
      "morphology.mountains.mountainMask",
      "hydrology.climate.precipitation",
      "hydrology.climate.surfaceWetness",
      "hydrology.climate.rainfallCodec",
      "hydrology.climate.baselineSurfaceTemperature",
      "hydrology.climate.indices.surfaceTemperatureC",
      "hydrology.hydrography.discharge",
      "hydrology.hydrography.upstreamArea",
      "hydrology.channelEvolution.incisionDepth",
      "hydrology.channelEvolution.roundingDelta",
      "hydrology.channelEvolution.clampDelta",
      "map.hydrology.lakes.plannedLakeMask",
      "map.hydrology.lakes.engineLakeMask",
      "map.hydrology.lakes.rejectedLakeMask",
      "map.rivers.riverClass",
      "map.rivers.projectedRiverMask",
      "map.rivers.plannedMinorRiverMask",
      "map.rivers.plannedMajorRiverMask",
      "map.rivers.engineRiverMask",
      "map.rivers.engineNavigableRiverMetadataMask",
      "map.rivers.riverMismatchMask",
      "map.rivers.engineMinorRiverMask",
      "ecology.pedology.soilType",
      "ecology.pedology.fertility",
      "ecology.biome.biomeIndex",
      "ecology.biome.vegetationDensity",
      "map.ecology.featureType",
    ];
    const missing = expected.filter((dataTypeKey) => !seenLayers.has(dataTypeKey));
    expect(missing).toEqual([]);
    expect([...seenLayers].filter(key => key.startsWith("morphology.routing."))).toEqual([]);
    expect(seenLayers.has("morphology.geomorphology.sedimentDelta")).toBe(false);
  });

  it("emits per-era variants for foundation tectonics", () => {
    const variantsByKey = new Map<string, Set<string>>();
    const captureViz: NonNullable<StepFacetSinks["viz"]> = (projections) => {
      for (const projection of projections) {
        if (!projection.variantKey) continue;
        const entry = variantsByKey.get(projection.dataTypeKey) ?? new Set<string>();
        entry.add(projection.variantKey);
        variantsByKey.set(projection.dataTypeKey, entry);
      }
    };

    runStandardRecipeTestMap({ execution: { facets: { viz: captureViz } } });

    const historyBoundaryVariants =
      variantsByKey.get("foundation.history.boundaryType") ?? new Set<string>();
    expect([...historyBoundaryVariants].some((key) => /^era:\d+$/.test(key))).toBe(true);

    const snapshotBoundaryVariants =
      variantsByKey.get("foundation.tectonics.boundaryType") ?? new Set<string>();
    expect(snapshotBoundaryVariants.has("snapshot:latest")).toBe(true);

    const upliftVariants =
      variantsByKey.get("foundation.history.upliftPotential") ?? new Set<string>();
    expect([...upliftVariants].some((key) => /^era:\d+$/.test(key))).toBe(true);
  });

  it("identifies the same physical phase across two and four observations", () => {
    const fields = [
      "hydrology.climate.baselineSurfaceTemperature",
      "hydrology.pressure.pressure",
      "hydrology.climate.precipitation",
      "hydrology.climate.surfaceWetness",
      "hydrology.wind.wind",
      "hydrology.current.current",
    ];
    for (const modeCount of [2, 4] as const) {
      const recipeConfig = createStandardRecipeTestConfig();
      const baseline = recipeConfig["hydrology-climate-baseline"]["climate-baseline"];
      baseline.seasonality.modeCount = modeCount;
      const seasonal: VizProjection[] = [];
      const viz: NonNullable<StepFacetSinks["viz"]> = (projections) => {
        for (const projection of projections) {
          if (projection.variantKey && fields.includes(projection.dataTypeKey)) {
            seasonal.push(projection);
          }
        }
      };
      runStandardRecipeTestMap({
        presetId: "MAPSIZE_TINY",
        mapSeed: TEST_MAP_SEED,
        recipeConfig,
        execution: { facets: { viz } },
      });
      const phases = modeCount === 2 ? [0.25, 0.75] : [0, 0.25, 0.5, 0.75];
      for (const field of fields) {
        const layers = seasonal.filter((item) => item.dataTypeKey === field);
        expect([...new Set(layers.map((item) => item.variantKey))]).toEqual(
          phases.map((phase) => `phase:${phase}`)
        );
        for (const layer of layers) {
          const phase = layer.variantKey?.slice("phase:".length);
          expect(layer.meta?.label).toContain(`Phase ${phase} From Northward Equinox`);
        }
      }
    }
  }, 30_000);

  it("emits annual and seasonal pressure grids with stable identities", () => {
    const pressureGrids: VizProjection[] = [];
    const captureViz: NonNullable<StepFacetSinks["viz"]> = (projections) => {
      pressureGrids.push(
        ...projections.filter(
          (projection) =>
            projection.kind === "grid" && projection.dataTypeKey === "hydrology.pressure.pressure"
        )
      );
    };

    runStandardRecipeTestMap({
      presetId: TEST_MAP_SIZE.id,
      mapSeed: TEST_MAP_SEED,
      execution: { facets: { viz: captureViz } },
    });

    const annual = pressureGrids.find((projection) => projection.variantKey === undefined);
    expect(annual).toMatchObject({
      kind: "grid",
      dataTypeKey: "hydrology.pressure.pressure",
      spaceId: "tile.hexOddQ",
      dims: TEST_MAP_SIZE.dimensions,
      field: { format: "f32" },
      meta: {
        label: "Circulation Pressure Anomaly (hPa)",
        group: "Hydrology / Pressure",
        visibility: "default",
      },
    });

    const seasonal = pressureGrids.filter((projection) => projection.variantKey !== undefined);
    expect(seasonal.map((projection) => projection.variantKey)).toEqual([
      "phase:0",
      "phase:0.25",
      "phase:0.5",
      "phase:0.75",
    ]);
    for (const [index, projection] of seasonal.entries()) {
      expect(projection).toMatchObject({
        kind: "grid",
        dataTypeKey: "hydrology.pressure.pressure",
        variantKey: `phase:${index / 4}`,
        spaceId: "tile.hexOddQ",
        dims: TEST_MAP_SIZE.dimensions,
        field: { format: "f32" },
        meta: {
          label: `Circulation Pressure Anomaly (Phase ${index / 4} From Northward Equinox)`,
          group: "Hydrology / Pressure",
          visibility: "debug",
        },
      });
    }
  });

  it("projects baseline thermal evidence and final climate indices", () => {
    const grids: VizProjection[] = [];
    const { context } = runStandardRecipeTestMap({
      execution: {
        facets: {
          viz: (projections) => {
            grids.push(
              ...projections.filter(
                (projection) =>
                  projection.kind === "grid" && projection.dataTypeKey.includes("urfaceTemperature")
              )
            );
          },
        },
      },
    });
    for (const [key, artifact, label] of [
      [
        "hydrology.climate.baselineSurfaceTemperature",
        climateArtifacts.thermalField,
        "Surface Temperature (Baseline C)",
      ],
      [
        "hydrology.climate.indices.surfaceTemperatureC",
        climateArtifacts.climateIndices,
        "Surface Temperature (C)",
      ],
    ] as const) {
      const annual = grids.find(
        (projection) => projection.dataTypeKey === key && projection.variantKey === undefined
      );
      expect(annual).toMatchObject({
        kind: "grid",
        dataTypeKey: key,
        field: { format: "f32" },
        meta: { label, visibility: "default" },
      });
      if (annual?.kind !== "grid") throw new Error("Expected annual thermal grid.");
      expect(annual.field.values).toBe(readArtifact(context, artifact).surfaceTemperatureC);
    }
    const seasonal = grids.filter((projection) => projection.variantKey !== undefined);
    expect(seasonal.map((projection) => projection.variantKey)).toEqual([
      "phase:0",
      "phase:0.25",
      "phase:0.5",
      "phase:0.75",
    ]);
    expect(
      seasonal.every(
        (projection) =>
          projection.dataTypeKey === "hydrology.climate.baselineSurfaceTemperature" &&
          projection.meta?.visibility === "debug"
      )
    ).toBe(true);
  });

  it("declutters noisy layers behind debug visibility", () => {
    const metasByKey = new Map<string, Array<VizLayerMeta | undefined>>();
    const captureViz: NonNullable<StepFacetSinks["viz"]> = (projections) => {
      for (const projection of projections) {
        metasByKey.set(projection.dataTypeKey, [
          ...(metasByKey.get(projection.dataTypeKey) ?? []),
          projection.meta,
        ]);
      }
    };

    runStandardRecipeTestMap({ execution: { facets: { viz: captureViz } } });

    const plateIdMetas = metasByKey.get("foundation.plates.tilePlateId");
    expect(plateIdMetas?.some((m) => m?.visibility === "default")).toBe(true);

    const boundaryTypeMetas = metasByKey.get("foundation.tectonics.boundaryType");
    expect(boundaryTypeMetas?.some((m) => m?.visibility === "default" && m?.role === "edges")).toBe(
      true
    );
    expect(boundaryTypeMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const movementMetas = metasByKey.get("foundation.plates.tileMovement");
    expect(movementMetas?.some((m) => m?.visibility === "default" && m?.role === "vector")).toBe(
      true
    );
    expect(movementMetas?.some((m) => m?.visibility === "debug" && m?.role === "magnitude")).toBe(
      true
    );
    expect(movementMetas?.some((m) => m?.visibility === "default" && m?.role === "arrows")).toBe(
      true
    );
    expect(movementMetas?.some((m) => m?.visibility === "debug" && m?.role === "centroids")).toBe(
      true
    );

    expect(metasByKey.has("morphology.routing.flow")).toBe(false);

    const closenessMetas = metasByKey.get("foundation.plates.tileBoundaryCloseness");
    expect(closenessMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const baseElevationMetas = metasByKey.get("foundation.crustTiles.baseElevation");
    expect(baseElevationMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const crustTypeMetas = metasByKey.get("foundation.crustTiles.type");
    expect(crustTypeMetas?.some((m) => m?.visibility === "default")).toBe(true);

    const sedimentMetas = metasByKey.get("morphology.substrate.sedimentDepth");
    expect(sedimentMetas?.some((m) => m?.visibility === "default")).toBe(true);

    const erodibilityMetas = metasByKey.get("morphology.substrate.erodibilityK");
    expect(erodibilityMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const albedoMetas = metasByKey.get("hydrology.cryosphere.albedo");
    expect(albedoMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const plannedLakeMetas = metasByKey.get("map.hydrology.lakes.plannedLakeMask");
    expect(
      plannedLakeMetas?.some((m) => m?.role === "physics" && m?.visibility === "default")
    ).toBe(true);

    const engineLakeMetas = metasByKey.get("map.hydrology.lakes.engineLakeMask");
    expect(engineLakeMetas?.some((m) => m?.role === "engine" && m?.visibility === "default")).toBe(
      true
    );

    const rejectedLakeMetas = metasByKey.get("map.hydrology.lakes.rejectedLakeMask");
    expect(rejectedLakeMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const permafrostMetas = metasByKey.get("ecology.biome.permafrost01");
    expect(permafrostMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const vegetationMetas = metasByKey.get("ecology.biome.vegetationDensity");
    expect(vegetationMetas?.some((m) => m?.visibility === "default")).toBe(true);
    expect(
      vegetationMetas?.some((m) => m?.visibility === "default" && m?.role === "centroids")
    ).toBe(true);

    const fertilityMetas = metasByKey.get("ecology.pedology.fertility");
    expect(fertilityMetas?.some((m) => m?.visibility === "default")).toBe(true);
    expect(
      fertilityMetas?.some((m) => m?.visibility === "default" && m?.role === "centroids")
    ).toBe(true);

    const rainfallAmpMetas = metasByKey.get("hydrology.climate.seasonality.precipitationAmplitude");
    expect(rainfallAmpMetas?.some((m) => m?.visibility === "default")).toBe(true);

    const humidityAmpMetas = metasByKey.get("hydrology.climate.seasonality.surfaceWetnessAmplitude");
    expect(humidityAmpMetas?.some((m) => m?.visibility === "default")).toBe(true);

    const snowMetas = metasByKey.get("hydrology.cryosphere.snowCover");
    expect(snowMetas?.some((m) => m?.visibility === "default")).toBe(true);

    const seaIceMetas = metasByKey.get("hydrology.cryosphere.seaIceCover");
    expect(seaIceMetas?.some((m) => m?.visibility === "default")).toBe(true);

    const rainfallMetas = metasByKey.get("hydrology.climate.precipitation");
    expect(rainfallMetas?.some((m) => m?.visibility === "default")).toBe(true);
    expect(
      rainfallMetas?.some(
        (m) =>
          m?.role === "centroids" &&
          m?.label === "Precipitation (Baseline Index)" &&
          m?.visibility === "default"
      )
    ).toBe(true);
    expect(
      rainfallMetas?.some(
        (m) => m?.role === "centroids" && m?.label === "Atmospheric Precipitation" && m?.visibility === "default"
      )
    ).toBe(true);

    const temperatureMetas = metasByKey.get("hydrology.climate.indices.surfaceTemperatureC");
    expect(temperatureMetas?.some((m) => m?.visibility === "default")).toBe(true);
    expect(
      temperatureMetas?.some(
        (m) =>
          m?.role === "centroids" &&
          m?.label === "Surface Temperature (C)" &&
          m?.visibility === "default"
      )
    ).toBe(true);

    const windMetas = metasByKey.get("hydrology.wind.wind");
    expect(windMetas?.some((m) => m?.visibility === "default" && m?.role === "vector")).toBe(true);
    expect(windMetas?.some((m) => m?.visibility === "debug" && m?.role === "magnitude")).toBe(true);
    expect(windMetas?.some((m) => m?.visibility === "default" && m?.role === "arrows")).toBe(true);
    expect(windMetas?.some((m) => m?.visibility === "debug" && m?.role === "centroids")).toBe(true);

    const currentMetas = metasByKey.get("hydrology.current.current");
    expect(currentMetas?.some((m) => m?.visibility === "default" && m?.role === "vector")).toBe(
      true
    );
    expect(currentMetas?.some((m) => m?.visibility === "debug" && m?.role === "magnitude")).toBe(
      true
    );
    expect(currentMetas?.some((m) => m?.visibility === "default" && m?.role === "arrows")).toBe(
      true
    );
    expect(currentMetas?.some((m) => m?.visibility === "debug" && m?.role === "centroids")).toBe(
      true
    );

    const shelfMaskMetas = metasByKey.get("morphology.shelf.shelfMask");
    expect(
      shelfMaskMetas?.some(
        (m) =>
          m?.visibility === "default" &&
          typeof m.palette === "object" &&
          m.palette.kind === "categorical"
      )
    ).toBe(true);

    const activeMarginMetas = metasByKey.get("morphology.shelf.activeMarginMask");
    expect(
      activeMarginMetas?.some((m) => m?.visibility === "default" && m?.role === "membership")
    ).toBe(true);

    const breakDepthMetas = metasByKey.get("morphology.shelf.breakDepth");
    expect(
      breakDepthMetas?.some(
        (m) =>
          m?.visibility === "default" &&
          typeof m.palette === "object" &&
          m.palette.kind === "continuous"
      )
    ).toBe(true);

    const nearshoreMetas = metasByKey.get("morphology.shelf.nearshoreCandidateMask");
    expect(nearshoreMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const depthGateMetas = metasByKey.get("morphology.shelf.depthGateMask");
    expect(depthGateMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const waterClassMetas = metasByKey.get("map.morphology.coasts.waterClass");
    expect(
      waterClassMetas?.some((m) => m?.visibility === "default" && m?.role === "membership")
    ).toBe(true);

    const sourceCoastMetas = metasByKey.get("map.morphology.coasts.sourceCoastMask");
    expect(
      sourceCoastMetas?.some((m) => m?.visibility === "default" && m?.role === "membership")
    ).toBe(true);

    const coastRingMetas = metasByKey.get("map.morphology.coasts.coastRingMask");
    expect(coastRingMetas?.some((m) => m?.visibility === "debug" && m?.role === "membership")).toBe(
      true
    );

    const projectedRiverMetas = metasByKey.get("map.rivers.projectedRiverMask");
    expect(
      projectedRiverMetas?.some((m) => m?.visibility === "default" && m?.role === "projection")
    ).toBe(true);

    const minorRiverIntentMetas = metasByKey.get("map.rivers.plannedMinorRiverMask");
    expect(
      minorRiverIntentMetas?.some((m) => m?.visibility === "default" && m?.role === "physics")
    ).toBe(true);

    const majorRiverIntentMetas = metasByKey.get("map.rivers.plannedMajorRiverMask");
    expect(
      majorRiverIntentMetas?.some((m) => m?.visibility === "default" && m?.role === "physics")
    ).toBe(true);

    const engineRiverMetas = metasByKey.get("map.rivers.engineRiverMask");
    expect(engineRiverMetas?.some((m) => m?.visibility === "default" && m?.role === "engine")).toBe(
      true
    );

    const engineNavigableMetadataMetas = metasByKey.get(
      "map.rivers.engineNavigableRiverMetadataMask"
    );
    expect(
      engineNavigableMetadataMetas?.some((m) => m?.visibility === "debug" && m?.role === "engine")
    ).toBe(true);

    const riverMismatchMetas = metasByKey.get("map.rivers.riverMismatchMask");
    expect(riverMismatchMetas?.some((m) => m?.visibility === "debug")).toBe(true);

    const engineMinorRiverMetas = metasByKey.get("map.rivers.engineMinorRiverMask");
    expect(
      engineMinorRiverMetas?.some((m) => m?.visibility === "debug" && m?.role === "engine")
    ).toBe(true);
  });
});
