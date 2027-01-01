import type { CurrentMapElevationSnapshot, RiverCapabilities } from "@civ7/adapter";
import {
  createRecipe,
  createStage,
  createStep,
  defineStep,
  type StepEngineDecl,
} from "@civ7/mapgen-core/authoring";
import type { MapContext } from "@mapgen/core/map-context.js";
import { buildStepTestDependencies } from "@mapgen/testing/index.js";
import type { IsEqual } from "type-fest";

type Expect<T extends true> = T;
declare const context: MapContext;

const stage = createStage({
  id: "air",
  steps: [
    createStep(defineStep({ id: "rain", requires: [], provides: [] }), {
      run(ctx, config, _ops, dependencies) {
        // @ts-expect-error Nesting a definition must not grant undeclared controls.
        config.rate;
        // @ts-expect-error Omitting engine methods means none are granted.
        dependencies.engine.setTerrainType(ctx, 0, 0, 3);
      },
    }),
  ],
});
type Nested = (typeof stage.steps)[0]["contract"];
type NoEngine = Expect<IsEqual<Nested["engine"], undefined>>;
type NoSetup = Expect<IsEqual<Nested["initialSetup"], undefined>>;
void (undefined as unknown as NoEngine);
void (undefined as unknown as NoSetup);
const empty = createRecipe({
  id: "weather",
  stages: [stage],
  operations: {},
});
empty.compile(context.setup, { air: {} });
// @ts-expect-error Empty steps do not appear in public settings.
empty.compile(context.setup, { air: { rain: { rate: 1 } } });

const SurfaceStep = createStep(
  defineStep({
    id: "surface-observer",
    requires: [],
    provides: [],
    engine: ["readCurrentMapWaterMask", "readCurrentMapTerrainTypes"],
  }),
  {
    run: (context, _config, _ops, dependencies) => {
      const waterMask = dependencies.engine.readCurrentMapWaterMask(context);
      const terrainTypes = dependencies.engine.readCurrentMapTerrainTypes(context);
      type WaterMaskIsUint8Array = Expect<IsEqual<typeof waterMask, Uint8Array>>;
      type TerrainTypesIsInt32Array = Expect<IsEqual<typeof terrainTypes, Int32Array>>;
      void (undefined as unknown as WaterMaskIsUint8Array);
      void (undefined as unknown as TerrainTypesIsInt32Array);

      // @ts-expect-error Undeclared engine methods are absent from this step's dependency surface.
      dependencies.engine.getBiomeType(context, 0, 0);
      // @ts-expect-error Engine methods are context-first occurrence capabilities.
      dependencies.engine.readCurrentMapWaterMask();
      // @ts-expect-error Raw adapter identity is never part of authored dependencies.
      dependencies.engine.adapter;
    },
  }
);

const ElevationStep = createStep(
  defineStep({
    id: "exact-elevation-projection",
    requires: [],
    provides: [],
    engine: ["setElevation", "generateCliffsFromElevation", "readCurrentMapElevationSnapshot"],
  }),
  {
    run: (context, _config, _ops, dependencies) => {
      dependencies.engine.setElevation(context, [0, 0.125] as const);
      dependencies.engine.generateCliffsFromElevation(context);
      const snapshot = dependencies.engine.readCurrentMapElevationSnapshot(context);
      type SnapshotIsExact = Expect<IsEqual<typeof snapshot, CurrentMapElevationSnapshot>>;
      void (undefined as unknown as SnapshotIsExact);
      // @ts-expect-error Numeric native intent must be an ordinary array.
      dependencies.engine.setElevation(context, new Float64Array(2));
      // @ts-expect-error Elevation writes require the exact occurrence context first.
      dependencies.engine.setElevation([0, 0.125]);
      // @ts-expect-error Declaring the explicit writer does not grant the stock generator.
      dependencies.engine.buildElevation(context);
      return snapshot;
    },
  }
);
buildStepTestDependencies(ElevationStep, context);
const RiverStep = createStep(
  defineStep({
    id: "explicit-river-projection",
    requires: [],
    provides: [],
    engine: ["getRiverCapabilities", "setRiverInfo", "finalizeRivers"],
  }),
  {
    run: (context, _config, _ops, dependencies) => {
      const capabilities = dependencies.engine.getRiverCapabilities(context);
      type CapabilitiesAreExact = Expect<IsEqual<typeof capabilities, RiverCapabilities>>;
      void (undefined as unknown as CapabilitiesAreExact);
      dependencies.engine.setRiverInfo(context, {
        x: 1,
        y: 1,
        direction: "NORTHWEST",
        riverClass: "MINOR",
      } as const);
      dependencies.engine.finalizeRivers(context, [false, 25, 2, 2] as const);
      // @ts-expect-error A writer declaration does not grant procedural river generation.
      dependencies.engine.modelRivers(context, 5, 15, 5);
      // @ts-expect-error Native enum integers are not portable river directions.
      dependencies.engine.setRiverInfo(context, { x: 1, y: 1, direction: 0, riverClass: "MINOR" });
      // @ts-expect-error Every finalization setting must be explicit.
      dependencies.engine.finalizeRivers(context, [false, 25, 2]);
      // @ts-expect-error River writes require the exact occurrence context first.
      dependencies.engine.setRiverInfo({ x: 1, y: 1, direction: "EAST", riverClass: "MINOR" });
    },
  }
);
buildStepTestDependencies(RiverStep, context);
buildStepTestDependencies(SurfaceStep, context);
// @ts-expect-error Engine-declaring step test dependencies require their exact active context.
buildStepTestDependencies(SurfaceStep);

const widenedEngineMethods: StepEngineDecl = ["getTerrainType"];
defineStep({
  id: "widened-engine-declaration",
  requires: [],
  provides: [],
  // @ts-expect-error Engine declarations must retain a literal tuple so the dependency surface is exact.
  engine: widenedEngineMethods,
});

defineStep({
  id: "private-random-method",
  requires: [],
  provides: [],
  // @ts-expect-error Adapter RNG is not authored MapGen randomness.
  engine: ["getRandomNumber"],
});

defineStep({
  id: "initial-map-identity-probe",
  requires: [],
  provides: [],
  // @ts-expect-error Initial map-size identity belongs to recipe setup admission.
  engine: ["getMapSizeId"],
});

defineStep({
  id: "initial-map-policy-probe",
  requires: [],
  provides: [],
  // @ts-expect-error Static map metadata belongs to recipe setup admission and Civ7 policy.
  engine: ["lookupMapInfo"],
});

defineStep({
  id: "initial-player-identity-probe",
  requires: [],
  provides: [],
  // @ts-expect-error Initial alive-player identity belongs to recipe setup admission.
  engine: ["getAliveMajorIds"],
});

defineStep({
  id: "unknown-engine-method",
  requires: [],
  provides: [],
  // @ts-expect-error Unknown adapter methods cannot enter a step contract.
  engine: ["notAnEngineMethod"],
});

defineStep({
  id: "removed-river-naming-method",
  requires: [],
  provides: [],
  // @ts-expect-error Removed native operations cannot enter a step contract.
  engine: ["defineNamedRivers"],
});

defineStep({
  id: "concrete-adapter-helper",
  requires: [],
  provides: [],
  // @ts-expect-error Concrete adapter helpers are not authored engine capabilities.
  engine: ["reset"],
});

void SurfaceStep;
