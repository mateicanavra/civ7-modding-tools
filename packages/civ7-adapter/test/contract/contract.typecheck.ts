import {
  type CurrentMapElevationSnapshot,
  createHeadlessAdapter,
  DEFAULT_PLOT_EFFECT_TYPES,
  type EngineAdapter,
  type FeatureData,
  findCiv7StandardMapSizePreset,
  getCiv7RowLatitude,
  type ProjectedRiverClass,
  type RiverCapabilities,
  type RiverDirection,
  type RiverFinalizationArgs,
  type RiverWriteIntent,
} from "@civ7/adapter";
import {
  createMockAdapter,
  MockAdapter,
  type MockAdapterConfig,
  type MockPlotEffectType,
} from "@civ7/adapter/testing";

// @ts-expect-error Only the testing entry exports the recording factory.
type RootFactory = typeof import("@civ7/adapter").createMockAdapter;
// @ts-expect-error Only the testing entry exports the recording class.
type RootRecorder = typeof import("@civ7/adapter").MockAdapter;
// @ts-expect-error The product entry has no test override configuration.
type RootConfig = import("@civ7/adapter").MockAdapterConfig;
// @ts-expect-error Test-specific plot effect types stay with the recorder.
type RootEffect = import("@civ7/adapter").MockPlotEffectType;

const headless = createHeadlessAdapter({
  dimensions: { width: 3, height: 1 },
  mapSizeId: "local",
  mapInfo: null,
  aliveMajorPlayerIds: [1],
  rng: () => 0,
  // @ts-expect-error Test-only counts cannot supply a native observation.
  officialDiscoveriesPlacedCount: 1,
});
// @ts-expect-error The host does not receive a recording double.
headless.calls;
const port: EngineAdapter = headless;
// @ts-expect-error Execution evidence does not extend the recipe authority surface.
port.readExecutionEvidence();

const config = {
  rngSeed: 7,
  plotEffectTypes: DEFAULT_PLOT_EFFECT_TYPES satisfies readonly MockPlotEffectType[],
} satisfies MockAdapterConfig;
const recorder: MockAdapter = createMockAdapter(config);
const adapter: EngineAdapter = recorder;
const feature: FeatureData = {
  Feature: 3,
  Direction: 0,
  Elevation: 1,
};

adapter.setFeatureType(0, 0, feature);
adapter.setElevation([0, -0.5, 1.25] as const);
adapter.generateCliffsFromElevation();
const riverDirection: RiverDirection = "SOUTHWEST";
const riverClass: ProjectedRiverClass = "MINOR";
const riverIntent: RiverWriteIntent = { x: 0, y: 0, direction: riverDirection, riverClass };
const riverFinalization: RiverFinalizationArgs = [false, 25, 2, 2] as const;
adapter.setRiverInfo(riverIntent);
adapter.finalizeRivers(riverFinalization);
const riverCapabilities: RiverCapabilities = adapter.getRiverCapabilities();
if (riverCapabilities.setRiverInfo.status === "unavailable") {
  const reason: string = riverCapabilities.setRiverInfo.reason;
  void reason;
}
// @ts-expect-error Projected intent is immutable.
riverIntent.x = 1;
// @ts-expect-error Finalization arguments are immutable.
riverFinalization[1] = 0;
// @ts-expect-error Portable directions are not native integer enums or grid slots.
adapter.setRiverInfo({ x: 0, y: 0, direction: 0, riverClass: "MINOR" });
// @ts-expect-error The native enum name is not the portable projected class.
adapter.setRiverInfo({ x: 0, y: 0, direction: "EAST", riverClass: "RIVER_MINOR" });
// @ts-expect-error Finalization requires the complete explicit tuple.
adapter.finalizeRivers([false, 25, 2]);
// @ts-expect-error Finalization accepts one tuple, not native positional arguments.
adapter.finalizeRivers(false, 25, 2, 2);
// @ts-expect-error Civ7 1.5 no longer exposes the automatic river-naming operation.
adapter.defineNamedRivers();
const elevationSnapshot: CurrentMapElevationSnapshot = adapter.readCurrentMapElevationSnapshot();
if (elevationSnapshot.status === "available") {
  const values: Float64Array = elevationSnapshot.values;
  void values;
} else {
  // @ts-expect-error Unavailable elevation cannot masquerade as numeric readback.
  elevationSnapshot.values;
}
// @ts-expect-error Native elevation dispatch takes an ordinary array, not a typed-array view.
adapter.setElevation(new Float64Array(3));
findCiv7StandardMapSizePreset("MAPSIZE_STANDARD");
getCiv7RowLatitude({ firstRowLatitude: 90, exclusiveEndLatitude: -90 }, 1, 0);

// @ts-expect-error Concrete lowering and setup capture are owned by the mod realization.
import { captureCiv7MapGenerationSetup, createCiv7Adapter } from "@civ7/adapter";

// @ts-expect-error The adapter no longer exposes a concrete runtime subpath.
import("@civ7/adapter/civ7");

// @ts-expect-error Map-script compilation is owned by the mod realization.
import("@civ7/adapter/map-script-build");
