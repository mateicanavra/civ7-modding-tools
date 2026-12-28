import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildRecipeDag, collectOperations, deriveRecipeConfigSchema } from "@swooper/mapgen-core/authoring";
import { Type } from "typebox";
import { describe, expect, it } from "vitest";
import { loadSwooperMapConfigCatalog } from "../../scripts/catalog-source";
import { createSwooperMapConfigSourceStore } from "../../scripts/config-source-store";
import ecology from "../../src/domain/ecology/router.js";
import hydrology from "../../src/domain/hydrology/router.js";
import morphology from "../../src/domain/morphology/router.js";
import { buildStandardRecipeDefaultConfig } from "../../src/recipes/standard/artifacts.js";
import { admitMapConfigCatalogConfig } from "../../src/maps/catalog/admission";
import { MAP_CONFIG_CATALOG_IDS } from "../../src/maps/catalog/membership";
import {
  admitStandardMapConfig,
  validateCanonicalMapConfig,
} from "../../src/maps/configs/canonical";
import standardRecipe, { STANDARD_STAGES } from "../../src/recipes/standard/recipe";
import { swooperStandardRecipeDagStages } from "../../src/recipes/studio-contracts/index.js";
import { createStandardRecipeTestInitialSetup } from "../recipes/swooper-physics-standard/fixtures/standard-recipe.js";
import { TEST_MAP_SIZE } from "../setup.js";

async function loadSwooperMapConfigRegistry() {
  return loadSwooperMapConfigCatalog();
}

function authoredEnvelope(
  config: Awaited<ReturnType<typeof loadSwooperMapConfigRegistry>>[number]
) {
  return config.canonicalConfig;
}

describe("Shipped map configs", () => {
  it("stay canonical, complete, and catalog-id backed", async () => {
    const configs = await loadSwooperMapConfigRegistry();

    expect(configs).toHaveLength(MAP_CONFIG_CATALOG_IDS.length);

    for (const [index, config] of configs.entries()) {
      expect(config.canonicalConfig.id).toBe(MAP_CONFIG_CATALOG_IDS[index]);
    }
  });

  it("owns authored source writes and exact rollback behind one opaque transaction", async () => {
    const [fixture] = await loadSwooperMapConfigRegistry();
    if (!fixture) throw new Error("Expected a shipped Swooper map config");
    const root = await mkdtemp(join(tmpdir(), "swooper-config-source-"));
    const source = createSwooperMapConfigSourceStore(root);
    const target = join(root, `${fixture.canonicalConfig.id}.config.json`);
    const previous = "{\"preserved\":true}\n";

    try {
      await writeFile(target, previous);
      const write = await source.prepareWrite(fixture.canonicalConfig);
      await write.write();
      expect(JSON.parse(await readFile(target, "utf8"))).toEqual(fixture.canonicalConfig);
      await expect(write.rollback()).resolves.toEqual({ restored: true });
      expect(await readFile(target, "utf8")).toBe(previous);

      const transient = {
        ...structuredClone(fixture.canonicalConfig),
        id: "transient-studio-config",
      };
      const transientWrite = await source.prepareWrite(transient);
      await transientWrite.write();
      const [loadedTransient] = await source.loadCatalog([transient.id]);
      expect(loadedTransient?.canonicalConfig).toEqual(transient);
      await expect(transientWrite.rollback()).resolves.toEqual({ deleted: true });
      await expect(readFile(join(root, "transient-studio-config.config.json"))).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rejects incomplete and unknown config JSON without backfilling defaults", async () => {
    const [fixture] = await loadSwooperMapConfigRegistry();
    if (!fixture) throw new Error("Expected shipped Swooper map configs");
    const schema = Type.Object(
      { authoredAmount: Type.Number({ default: 3 }) },
      { additionalProperties: false }
    );
    const missingDefaultedValue = {
      ...structuredClone(authoredEnvelope(fixture)),
      config: {},
    };
    expect(() =>
      validateCanonicalMapConfig({
        fileName: `${fixture.canonicalConfig.id}.config.json`,
        raw: missingDefaultedValue,
        recipeSchema: schema,
      })
    ).toThrow("complete recipe config JSON");

    const unknownProperty = {
      ...structuredClone(authoredEnvelope(fixture)),
      config: { authoredAmount: 3, unexpected: true },
    };

    expect(() =>
      validateCanonicalMapConfig({
        fileName: `${fixture.canonicalConfig.id}.config.json`,
        raw: unknownProperty,
        recipeSchema: schema,
      })
    ).toThrow("Unknown key");
  });

  it("admits against the freshly supplied recipe schema into an immutable exact snapshot", async () => {
    const schema = deriveRecipeConfigSchema(STANDARD_STAGES);
    const freshSchema = Type.Object(
      {
        ...schema.properties,
        "fresh-schema-property": Type.Object({}, { additionalProperties: false }),
      },
      { additionalProperties: false }
    );
    const [fixture] = await loadSwooperMapConfigRegistry();
    if (!fixture) throw new Error("Expected a shipped Swooper map config");
    const raw = structuredClone(fixture.canonicalConfig) as Record<string, unknown>;
    const config = raw.config as Record<string, unknown>;
    config["fresh-schema-property"] = {};
    const submittedJson = JSON.stringify(raw);

    expect(() => admitStandardMapConfig(raw)).toThrow("Unknown key");
    const admitted = admitMapConfigCatalogConfig({
      configId: fixture.canonicalConfig.id,
      canonicalConfig: raw,
      recipeSchema: freshSchema,
    });

    expect(JSON.stringify(admitted.canonicalConfig)).toBe(submittedJson);
    expect(admitted.canonicalConfig).toEqual(raw);
    expect(admitted.canonicalConfig).not.toBe(raw);
    expect(Object.isFrozen(admitted.canonicalConfig)).toBe(true);
    expect(Object.isFrozen(admitted.canonicalConfig.config)).toBe(true);
    raw.name = "Mutated source alias";
    expect(admitted.canonicalConfig.name).not.toBe(raw.name);
  });

  it("rejects a canonical envelope whose id disagrees with its id-derived filename", async () => {
    const [fixture] = await loadSwooperMapConfigRegistry();
    if (!fixture) throw new Error("Expected a shipped Swooper map config");
    expect(() =>
      admitMapConfigCatalogConfig({
        configId: `not-${fixture.canonicalConfig.id}`,
        canonicalConfig: fixture.canonicalConfig,
      })
    ).toThrow("must match file stem");
  });

  it("compiles every shipped config into an executable stage plan", async () => {
    const configs = await loadSwooperMapConfigRegistry();

    for (const config of configs) {
      const canonicalConfig = config.canonicalConfig;
      const compiled = standardRecipe.compileConfig(
        createStandardRecipeTestInitialSetup({
          preset: TEST_MAP_SIZE,
          mapConfig: canonicalConfig,
        }),
        canonicalConfig.config
      );

      expect(Object.keys(compiled).length, canonicalConfig.id).toBeGreaterThan(0);
      const authored = canonicalConfig.config["hydrology-climate-baseline"];
      const baseline = compiled["hydrology-climate-baseline"]["climate-baseline"];
      const thermal = authored["climate-baseline"].computeThermalState;
      expect(authored["climate-baseline"].computeSeasonalSampling).toEqual({
        strategy: "periodic-cycle", config: { phaseCount: 24 },
      });
      expect(authored["climate-baseline"].computeRadiativeForcing).toEqual({
        strategy: "daily-solar-fourier", config: {},
      });
      expect(thermal.strategy).toBe("periodic-response");
      for (const [key, strategy] of [
        ["computeAtmosphericCirculation", "geostrophic-proxy"],
        ["computeOceanSurfaceCurrents", "wind-gyre-projection"],
        ["computeMoistureForcing", "source-limited"],
      ] as const) {
        expect(authored["climate-baseline"][key].strategy).toBe(strategy);
        expect(baseline[key].strategy).toBe(strategy);
      }
      const temperatureOffset = authored.knobs.temperature === "hot" ? 5 : authored.knobs.temperature === "cold" ? -5 : 0;
      expect(baseline.computeThermalState.config).toEqual({
        ...thermal.config, annualOffsetC: thermal.config.annualOffsetC + temperatureOffset,
      });
    }
  });

  it("adopts the exact certified candidate while retaining each product's hillslope controls", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    const expected = {
      "swooper-earthlike": { diffusion: 0.23, eras: 1, worldAge: "young", erosion: "low" },
      "swooper-desert-mountains": { diffusion: 0.12, eras: 3, worldAge: "old", erosion: "normal" },
      "sundered-archipelago": { diffusion: 0.2, eras: 2, worldAge: "mature", erosion: "normal" },
    } as const;
    for (const { canonicalConfig } of configs) {
      const erosion = canonicalConfig.config["morphology-erosion"];
      const selected = erosion.geomorphology.geomorphology;
      const controls = expected[canonicalConfig.id as keyof typeof expected];
      expect(selected).toEqual({
        strategy: "hillslope-diffusion",
        config: {
          worldAge: controls.worldAge,
          geomorphology: { diffusion: { rate: controls.diffusion }, eras: controls.eras },
        },
      });
      expect(erosion.knobs.erosion).toBe(controls.erosion);
      expect(canonicalConfig.config["hydrology-hydrography"].terrainEvolution).toEqual({
        cycles: 1,
        computeChannelIncision: {
          strategy: "implicit-stream-power", config: { rate: 0.02, m: 0.5, n: 1 },
        },
      });
    }
    const defaults = buildStandardRecipeDefaultConfig();
    expect(defaults).not.toHaveProperty("morphology-routing");
    expect(defaults["morphology-erosion"].geomorphology.geomorphology.strategy).toBe("hillslope-diffusion");
    expect(morphology).not.toHaveProperty("routing");
    expect(Object.keys(morphology.erosion.ops.computeGeomorphicCycle.strategies)).toEqual(["hillslope-diffusion"]);
  });

  it("strictly refuses deleted routing stages and displaced process selections across the catalog", async () => {
    for (const { canonicalConfig } of await loadSwooperMapConfigRegistry()) {
      expect(() => admitStandardMapConfig({
        ...canonicalConfig,
        config: { ...canonicalConfig.config, "morphology-routing": {} },
      })).toThrow("Unknown key");
      const stage = canonicalConfig.config["morphology-erosion"];
      const selected = stage.geomorphology.geomorphology;
      for (const obsolete of [
        { ...selected, strategy: "stream-power-diffusion" },
        ...["fluvial", "deposition"].map(process => ({
          ...selected,
          config: {
            ...selected.config,
            geomorphology: { ...selected.config.geomorphology, [process]: { rate: 0 } },
          },
        })),
      ]) {
        expect(() => admitStandardMapConfig({
          ...canonicalConfig,
          config: {
            ...canonicalConfig.config,
            "morphology-erosion": { ...stage, geomorphology: { geomorphology: obsolete } },
          },
        })).toThrow();
      }
    }
  });

  it("derives a routing-free live operation registry and DAG without replacing dependency edges", () => {
    const registry = collectOperations(morphology);
    expect(registry).not.toHaveProperty("morphology/compute-flow-routing");
    for (const id of [
      "morphology/compute-geomorphic-cycle",
      "morphology/compute-channel-incision",
      "morphology/compute-channel-topography",
    ]) expect(registry).toHaveProperty(id);
    const dag = buildRecipeDag({
      recipeId: "standard", namespace: "mod-swooper-maps", stages: swooperStandardRecipeDagStages,
    });
    expect(dag.stages.map(stage => stage.stageId)).not.toContain("morphology-routing");
    expect(dag.edges.some(edge => edge.artifact.id === "artifact:morphology.routing")).toBe(false);
    expect(dag.diagnostics.filter(diagnostic => diagnostic.kind !== "artifact-consumer-missing")).toEqual([]);
    expect(dag.edges).toEqual(expect.arrayContaining([
      expect.objectContaining({
        artifact: expect.objectContaining({ id: "artifact:morphology.topography.base" }),
        to: expect.objectContaining({ stepId: "geomorphology" }),
      }),
      expect.objectContaining({
        artifact: expect.objectContaining({ id: "artifact:morphology.topography.initial" }),
        to: expect.objectContaining({ stepId: "network" }),
      }),
      expect.objectContaining({
        artifact: expect.objectContaining({ id: "artifact:morphology.topography" }),
        from: expect.objectContaining({ stepId: "network" }),
        to: expect.objectContaining({ stepId: "mountains" }),
      }),
    ]));
  });

  it("refuses saved retired climate selectors and controls rather than translating them", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    for (const { canonicalConfig } of configs) {
      const stage = canonicalConfig.config["hydrology-climate-baseline"];
      const baseline = stage["climate-baseline"];
      for (const [key, obsolete] of [
        ["computeSeasonalSampling", { strategy: "legacy-snapshots", config: {} }],
        ["computeRadiativeForcing", { strategy: "latitude-insolation", config: {} }],
        ["computeThermalState", { strategy: "insolation-lapse-rate", config: {} }],
        ["computeAtmosphericCirculation", {
          strategy: "latitude",
          config: { windJetStreaks: 0, windJetStrength: 0, windVariance: 0 },
        }],
        ["computeOceanSurfaceCurrents", { strategy: "latitude", config: { strength: 0 } }],
        ["transportMoisture", {
          strategy: "cardinal", config: { iterations: 0, advection: 0.65, retention: 0.92 },
        }],
        ["computePrecipitation", {
          strategy: "baseline",
          config: {
            rainfallScale: 180, humidityExponent: 1, noiseAmplitude: 0, noiseScale: 0.12,
            waterGradient: { radius: 5, perRingBonus: 4, lowlandBonus: 2, lowlandElevationMax: 150 },
            orographic: { steps: 4, reductionBase: 8, reductionPerStep: 6, barrierElevationM: 500 },
          },
        }],
        ["computeRadiativeForcing", { ...baseline.computeRadiativeForcing, config: { latitudeExponent: 1.2 } }],
        ["computeThermalState", { ...baseline.computeThermalState, config: { ...baseline.computeThermalState.config, landCoolingC: 3.2 } }],
      ] as const) {
        expect(() => admitStandardMapConfig({
          ...canonicalConfig,
          config: { ...canonicalConfig.config, "hydrology-climate-baseline": {
            ...stage, "climate-baseline": { ...baseline, [key]: obsolete },
          } },
        })).toThrow();
      }
    }
  });

  it("retains Earthlike's supported seasonal habitat", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    const earthlike = configs.find(({ canonicalConfig }) => canonicalConfig.id === "swooper-earthlike")!.canonicalConfig;
    const classifier = earthlike.config["ecology-biomes"].biomes.classify.config;
    expect(classifier.aridity.moistureShiftThresholds[0]).toBe(
      ecology.biomes.ops.classifyBiomes.defaultConfig.config.aridity.moistureShiftThresholds[0]
    );
    expect(classifier.aridity.moistureShiftThresholds).toEqual([0.45, 0.66]);
    expect(classifier.temperature.tropicalColdMonthMeanMinC).toBe(18);
    expect(classifier.vegetation.energyMaxC).toBe(24);
    expect(Object.fromEntries(configs.map(({ canonicalConfig }) => [
      canonicalConfig.id, canonicalConfig.config["ecology-biomes"].biomes.classify.config.vegetation.energyMaxC,
    ]))).toEqual({ "swooper-earthlike": 24, "swooper-desert-mountains": 25, "sundered-archipelago": 24 });
  });

  it("admits source-limited rates before adjusting wetness exactly once", async () => {
    const [{ canonicalConfig }] = await loadSwooperMapConfigRegistry();
    const setup = createStandardRecipeTestInitialSetup({ mapConfig: canonicalConfig });
    function compile(dryness: "dry" | "mix" | "wet", wetnessScale: number) {
      const config = structuredClone(canonicalConfig.config);
      const stage = config["hydrology-climate-baseline"];
      stage.knobs.dryness = dryness;
      stage["climate-baseline"].computeMoistureForcing.config.wetnessScale = wetnessScale;
      const result = standardRecipe.compileConfig(setup, config);
      return result["hydrology-climate-baseline"]["climate-baseline"].computeMoistureForcing.config.wetnessScale;
    }
    expect(compile("wet", 2)).toBeCloseTo(2.3);
    expect(compile("mix", 2)).toBe(2);
    expect(compile("dry", 2)).toBeCloseTo(1.7);
    expect(() => compile("dry", 2.01)).toThrow(/wetnessScale/);
  });

  it("compiles Earthlike's authored river and relief controls with unchanged periodic climate", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    expect(Object.fromEntries(configs.map(({ canonicalConfig }) => [
      canonicalConfig.id,
      canonicalConfig.config["hydrology-climate-baseline"]["climate-baseline"].computeThermalState.config.lapseRateCPerElevationUnit,
    ]))).toEqual({
      "swooper-earthlike": -0.15,
      "swooper-desert-mountains": -0.0065,
      "sundered-archipelago": -0.0065,
    });
    expect(buildStandardRecipeDefaultConfig()["hydrology-climate-baseline"]["climate-baseline"].computeThermalState).toEqual({
      strategy: "periodic-response",
      config: { annualOffsetC: 0, lapseRateCPerElevationUnit: -0.0065, minC: -40, maxC: 50 },
    });
    const earthlike = configs.find((entry) => entry.canonicalConfig.id === "swooper-earthlike");
    if (!earthlike) throw new Error("Expected the shipped Earthlike config");
    const canonicalConfig = earthlike.canonicalConfig;
    const compiled = standardRecipe.compileConfig(
      createStandardRecipeTestInitialSetup({ mapConfig: canonicalConfig }),
      canonicalConfig.config
    );
    const baseline = compiled["hydrology-climate-baseline"]["climate-baseline"];
    const refine = compiled["hydrology-climate-refine"]["climate-refine"];
    const riverNetwork = {
      strategy: "discharge-percentiles",
      config: {
        minorPercentile: 0.74,
        majorPercentile: 0.95,
        minMinorDischarge: 0,
        minMajorDischarge: 0,
      },
    };
    expect(canonicalConfig.config["hydrology-hydrography"].knobs.riverDensity).toBe("normal");
    expect(canonicalConfig.config["hydrology-hydrography"].projectRiverNetwork).toEqual(riverNetwork);
    expect(compiled["hydrology-hydrography"].network.projectRiverNetwork).toEqual(riverNetwork);
    if (
      baseline.computeThermalState.strategy !== "periodic-response" ||
      baseline.computeRadiativeForcing.strategy !== "daily-solar-fourier" ||
      baseline.computeSeasonalSampling.strategy !== "periodic-cycle" ||
      baseline.computeAtmosphericCirculation.strategy !== "geostrophic-proxy" ||
      baseline.computeMoistureForcing.strategy !== "source-limited"
    ) {
      throw new Error("Expected Earthlike's matching periodic thermal, solar, sampling, circulation, and precipitation strategies");
    }

    // Check effective values so a broad knob cannot silently stack on exact authored controls.
    expect({
      seasonality: baseline.seasonality,
      integrationPhaseCount: baseline.computeSeasonalSampling.config.phaseCount,
      solarConfig: baseline.computeRadiativeForcing.config,
      thermalConfig: baseline.computeThermalState.config,
      atmosphericAggregate: baseline.computeAtmosphericAggregate,
      moistureAggregate: baseline.computeMoistureAggregate,
      pressureDrivenRms: baseline.computeAtmosphericCirculation.config.pressureDrivenRms,
      moistureForcing: baseline.computeMoistureForcing.config,
    }).toEqual({
      seasonality: { modeCount: 4, axialTiltDeg: 23.44 },
      integrationPhaseCount: 24,
      solarConfig: {},
      thermalConfig: { annualOffsetC: 0, lapseRateCPerElevationUnit: -0.15, minC: -40, maxC: 50 },
      atmosphericAggregate: { strategy: "phase-reduction", config: {} },
      moistureAggregate: { strategy: "phase-reduction", config: {} },
      pressureDrivenRms: 95,
      moistureForcing: {
        marineSourceRate: 900,
        backgroundExtractionRate: 1.2,
        ascentExtractionRate: 4,
        transportSpeed: 80,
        terrainGradientReference: 300,
        wetnessScale: 1,
      },
    });
    expect(refine).not.toHaveProperty("computeRadiativeForcing");
    expect(refine).not.toHaveProperty("computeThermalState");
  });

  it("compiles all three reef selections with unchanged atoll and planner controls", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    expect(configs).toHaveLength(MAP_CONFIG_CATALOG_IDS.length);
    expect(ecology.features.ops.scoreReefAtoll.defaultConfig).toEqual({
      strategy: "warm-ocean-bank",
      config: {
        tempWarmStartC: 18,
        tempWarmEndC: 30,
        shallowDepthM: 0,
        deepDepthM: 100,
        minDistanceToCoast: 4,
        maxDistanceToCoast: 8,
      },
    });
    const actual: Record<string, unknown> = {};
    for (const { canonicalConfig } of configs) {
      const compiled = standardRecipe.compileConfig(
        createStandardRecipeTestInitialSetup({ preset: TEST_MAP_SIZE, mapConfig: canonicalConfig }),
        canonicalConfig.config
      );
      const authoredAtoll = canonicalConfig.config["ecology-features"]["score-layers"].scoreReefAtoll;
      const atoll = compiled["ecology-features"]["score-layers"].scoreReefAtoll;
      expect(atoll, canonicalConfig.id).toEqual(authoredAtoll);
      expect(atoll.strategy, canonicalConfig.id).toBe("warm-ocean-bank");
      expect(atoll.config, canonicalConfig.id).toMatchObject({
        tempWarmStartC: 18,
        tempWarmEndC: 30,
        shallowDepthM: 0,
        deepDepthM: 100,
        minDistanceToCoast: 4,
      });
      const reef = compiled["ecology-features"]["plan-reefs"].planReefs;
      expect(reef.strategy).toBe("habitat");
      expect(reef.config).not.toHaveProperty("stride");
      actual[canonicalConfig.id] = reef.config;
    }
    expect(actual).toEqual({
      "swooper-earthlike": { minConfidence01: 0.84, minSpacingTiles: 2 },
      "swooper-desert-mountains": { minConfidence01: 0.62, minSpacingTiles: 2 },
      "sundered-archipelago": { minConfidence01: 0.52, minSpacingTiles: 3 },
    });
  });

  it("admits historical ids only as explicitly supplied current-schema user envelopes", async () => {
    const [fixture] = await loadSwooperMapConfigRegistry();
    if (!fixture) throw new Error("Expected the shipped Earthlike config");
    for (const id of [
      "shattered-ring", "mountains-of-time-earthlike", "latest-juicy",
      "mountain-patch", "mountains-of-time-original",
    ]) {
      const submitted = { ...structuredClone(fixture.canonicalConfig), id };
      expect(admitStandardMapConfig(submitted)).toEqual(submitted);
      expect(MAP_CONFIG_CATALOG_IDS).not.toContain(id);
    }
  });

  it("admits all three fertility-free bog and mangrove envelopes while retaining marsh and planner controls", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    expect(configs).toHaveLength(3);
    const expectedFloors = {
      "swooper-earthlike": 0.42,
      "swooper-desert-mountains": 0.32,
      "sundered-archipelago": 0.35,
    } as const;
    for (const { canonicalConfig } of configs) {
      const before = structuredClone(canonicalConfig);
      const stage = canonicalConfig.config["ecology-features"];
      const scoring = stage["score-layers"];
      const bog = scoring.scoreWetTundraBog;
      const mangrove = scoring.scoreWetMangrove;
      expect(bog).toEqual({
        strategy: "cold-hydromorphic",
        config: { waterMin01: 0.55, freezeMin01: 0.55, tempColdMaxC: 4, tempWarmMaxC: 14 },
      });
      expect(scoring.scoreWetMarsh.config.fertilityMin01).toBe(0.2);
      expect(mangrove).toEqual({
        strategy: "warm-intertidal",
        config: { aridityMax01: 0.7, tempWarmStartC: 18, tempWarmEndC: 30 },
      });
      expect(stage["plan-wetlands"].planWetlands).toEqual({
        strategy: "habitat-confidence",
        config: { minConfidence01: expectedFloors[canonicalConfig.id as keyof typeof expectedFloors] },
      });
      expect(admitStandardMapConfig(canonicalConfig)).toEqual(canonicalConfig);
      const compiled = standardRecipe.compileConfig(
        createStandardRecipeTestInitialSetup({ mapConfig: canonicalConfig }),
        canonicalConfig.config
      )["ecology-features"];
      expect(compiled["score-layers"].scoreWetTundraBog).toEqual(bog);
      expect(compiled["score-layers"].scoreWetMarsh).toEqual(scoring.scoreWetMarsh);
      expect(compiled["score-layers"].scoreWetMangrove).toEqual(scoring.scoreWetMangrove);
      expect(compiled["plan-wetlands"]).toEqual(stage["plan-wetlands"]);
      for (const key of ["scoreWetTundraBog", "scoreWetMangrove"] as const) {
        const selection = scoring[key];
        expect(() => admitStandardMapConfig({
          ...canonicalConfig,
          config: {
            ...canonicalConfig.config,
            "ecology-features": {
              ...stage,
              "score-layers": {
                ...scoring,
                [key]: { ...selection, config: { ...selection.config, fertilityMin01: 0.1 } },
              },
            },
          },
        })).toThrow("Unknown key");
      }
      expect(canonicalConfig).toEqual(before);
    }
  });

  it("rejects retired biome majority strategy and edge controls through canonical admission", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    for (const { canonicalConfig } of configs) {
      const stage = canonicalConfig.config["ecology-biomes"];
      const classify = stage.biomes.classify;
      expect(classify.strategy).toBe("biophysical");
      for (const obsolete of [
        { ...classify, strategy: "biophysical-gaussian" },
        { ...classify, config: { ...classify.config, edgeRefine: { radius: 1, iterations: 3 } } },
      ]) {
        expect(() => admitStandardMapConfig({
          ...canonicalConfig,
          config: {
            ...canonicalConfig.config,
            "ecology-biomes": { ...stage, biomes: { classify: obsolete } },
          },
        })).toThrow();
      }
    }
  });

  it("rejects retired reef strategy and stride controls through canonical admission", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    for (const { canonicalConfig } of configs) {
      const stage = canonicalConfig.config["ecology-features"];
      const reef = stage["plan-reefs"].planReefs;
      for (const obsolete of [
        { ...reef, config: { ...reef.config, stride: 2 } },
        { strategy: "habitat", config: { minConfidence01: reef.config.minConfidence01, stride: 2 } },
        { strategy: "diagonal-stride", config: { minConfidence01: reef.config.minConfidence01, stride: 10 } },
      ]) {
        expect(() => admitStandardMapConfig({
          ...canonicalConfig,
          config: {
            ...canonicalConfig.config,
            "ecology-features": { ...stage, "plan-reefs": { planReefs: obsolete } },
          },
        })).toThrow();
      }
    }
  });

  it("admits marine-temperature ice envelopes and strictly retires alpine feature authoring", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    expect(configs).toHaveLength(3);
    for (const { canonicalConfig } of configs) {
      const stage = canonicalConfig.config["ecology-features"];
      const scoring = stage["score-layers"];
      const ice = scoring.scoreIce;
      expect(ice).toEqual({
        strategy: "marine-temperature",
        config: { seaTempColdC: -10, seaTempWarmC: -2 },
      });
      expect(admitStandardMapConfig(canonicalConfig)).toEqual(canonicalConfig);
      const before = structuredClone(canonicalConfig);
      for (const obsolete of [
        { ...ice, strategy: "thermal-elevation" },
        { ...ice, config: { ...ice.config, alpineElevationMinM: 2200 } },
        { ...ice, config: { ...ice.config, alpineElevationMaxM: 3400 } },
        { ...ice, config: { ...ice.config, alpineFreezeMin01: 0.55 } },
        {
          strategy: "thermal-elevation",
          config: {
            ...ice.config, alpineElevationMinM: 2200, alpineElevationMaxM: 3400,
            alpineFreezeMin01: 0.55,
          },
        },
        { strategy: "marine-temperature", config: { seaTempColdC: -10 } },
      ]) {
        expect(() => admitStandardMapConfig({
          ...canonicalConfig,
          config: {
            ...canonicalConfig.config,
            "ecology-features": { ...stage, "score-layers": { ...scoring, scoreIce: obsolete } },
          },
        })).toThrow();
      }
      expect(canonicalConfig).toEqual(before);
    }
    expect(ecology.features.ops.scoreIce.defaultConfig).toEqual({
      strategy: "marine-temperature", config: { seaTempColdC: -10, seaTempWarmC: -2 },
    });
  });

  it("bounds reef spacing to integers from one through twelve and provides a complete spacing-one default", async () => {
    const [fixture] = await loadSwooperMapConfigRegistry();
    if (!fixture) throw new Error("Expected a shipped Swooper map config");
    const { canonicalConfig } = fixture;
    const stage = canonicalConfig.config["ecology-features"];
    const reef = stage["plan-reefs"].planReefs;
    for (const minSpacingTiles of [-1, 0, 1.5, 13]) {
      expect(() => admitStandardMapConfig({
        ...canonicalConfig,
        config: {
          ...canonicalConfig.config,
          "ecology-features": {
            ...stage,
            "plan-reefs": { planReefs: { ...reef, config: { ...reef.config, minSpacingTiles } } },
          },
        },
      })).toThrow();
    }
    for (const minSpacingTiles of [1, 12]) {
      const admitted = admitStandardMapConfig({
        ...canonicalConfig,
        config: {
          ...canonicalConfig.config,
          "ecology-features": {
            ...stage,
            "plan-reefs": { planReefs: { ...reef, config: { ...reef.config, minSpacingTiles } } },
          },
        },
      });
      expect(admitted.config["ecology-features"]["plan-reefs"].planReefs.config.minSpacingTiles).toBe(minSpacingTiles);
    }
    const compiled = standardRecipe.compileConfig(
      createStandardRecipeTestInitialSetup({ mapConfig: canonicalConfig }),
      {
        ...canonicalConfig.config,
        "ecology-features": { ...stage, "plan-reefs": { planReefs: ecology.features.ops.planReefs.defaultConfig } },
      }
    );
    expect(compiled["ecology-features"]["plan-reefs"].planReefs).toEqual({
      strategy: "habitat",
      config: { minConfidence01: 0.55, minSpacingTiles: 1 },
    });
  });

  it("rejects retired refinement thermal controls through public admission", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    for (const { canonicalConfig } of configs) {
      const stage = canonicalConfig.config["hydrology-climate-refine"];
      const baseline = canonicalConfig.config["hydrology-climate-baseline"]["climate-baseline"];
      const obsoleteStages = [
        { ...stage, knobs: { ...stage.knobs, temperature: "temperate" } },
        ...["computeRadiativeForcing", "computeThermalState"].map((key) => ({
          ...stage,
          "climate-refine": {
            ...stage["climate-refine"],
            [key]: baseline[key as "computeRadiativeForcing" | "computeThermalState"],
          },
        })),
      ];
      for (const obsolete of obsoleteStages) {
        expect(() => admitStandardMapConfig({
          ...canonicalConfig,
          config: { ...canonicalConfig.config, "hydrology-climate-refine": obsolete },
        })).toThrow("Unknown key");
      }
    }
  });

  it("rejects retired precipitation refinement and its dryness knob across the catalog", async () => {
    expect(collectOperations(hydrology)).not.toHaveProperty("hydrology/refine-precipitation");
    for (const { canonicalConfig } of await loadSwooperMapConfigRegistry()) {
      const stage = canonicalConfig.config["hydrology-climate-refine"];
      expect(stage.knobs).toEqual({ cryosphere: "on" });
      expect(stage["climate-refine"]).not.toHaveProperty("refinePrecipitation");
      for (const obsolete of [
        ...["wet", "mix", "dry"].map((dryness) => ({
          ...stage, knobs: { ...stage.knobs, dryness },
        })),
        {
          ...stage,
          "climate-refine": {
            ...stage["climate-refine"],
            refinePrecipitation: { strategy: "riparian-basin-wetness", config: {} },
          },
        },
      ]) {
        expect(() => admitStandardMapConfig({
          ...canonicalConfig,
          config: { ...canonicalConfig.config, "hydrology-climate-refine": obsolete },
        })).toThrow("Unknown key");
      }
    }
  });

  it("rejects retired physical-water models and projection selectors across the catalog", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    for (const { canonicalConfig } of configs) {
      const raw = structuredClone(canonicalConfig);
      for (const model of ["legacy-procedural", "authored-network"]) {
        expect(() => admitStandardMapConfig({
          ...raw,
          config: { ...raw.config, "map-rivers": { projection: { model } } },
        })).toThrow("Unknown key");
      }
      const waterStage = raw.config["hydrology-hydrography"];
      expect(() => admitStandardMapConfig({
        ...raw,
        config: { ...raw.config, "hydrology-hydrography": {
          ...waterStage, water: { ...waterStage.water, model: "legacy-sink-budget" },
        } },
      })).toThrow();
      const runoff = waterStage.water.computeLocalRunoff;
      for (const obsolete of [
        { strategy: "precipitation-attributed", config: {} },
        { ...runoff, config: { infiltrationFraction: .15 } },
        { ...runoff, config: { humidityDampening: .25 } },
      ]) {
        expect(() => admitStandardMapConfig({
          ...raw,
          config: { ...raw.config, "hydrology-hydrography": {
            ...waterStage, water: { ...waterStage.water, computeLocalRunoff: obsolete },
          } },
        })).toThrow();
      }
    }
  });

  it("rejects obsolete sink-budget controls on certified water", async () => {
    const configs = await loadSwooperMapConfigRegistry();
    const raw = structuredClone(configs.find((entry) => entry.canonicalConfig.id === "swooper-earthlike")!.canonicalConfig);
    const stage = raw.config["hydrology-hydrography"];
    if (!stage || typeof stage !== "object" || !("water" in stage)) throw new Error("Missing water selection");
    const water = stage.water;
    if (!water || typeof water !== "object") throw new Error("Missing certified water");
    expect(() => admitStandardMapConfig({
      ...raw,
      config: { ...raw.config, "hydrology-hydrography": { ...stage, water: { ...water, lakeiness: "many" } } },
    })).toThrow();
  });
});
