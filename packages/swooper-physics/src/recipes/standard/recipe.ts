import { artifacts as hydrography } from "../../domain/hydrology/modules/hydrography/artifacts/index.js";
import { artifacts as starts } from "../../domain/placement/modules/starts/artifacts/index.js";
import ecologyDomain from "../../domain/ecology/router.js";
import foundationDomain from "../../domain/foundation/router.js";
import hydrologyDomain from "../../domain/hydrology/router.js";
import morphologyDomain from "../../domain/morphology/router.js";
import placementDomain from "../../domain/placement/router.js";
import resourcesDomain from "../../domain/resources/router.js";
import {
  bindRecipe,
  type CompiledRecipeConfigOf,
  collectOperations,
  createRecipe,
  type RecipePublicConfigOf,
} from "@civ7/mapgen-core/authoring";
import { orderStandardStages } from "./contract-manifest.js";
import { STANDARD_INITIAL_SETUP } from "./initial-setup.js";
import ecologyBiomes from "./stages/ecology/biomes/index.js";
import ecologyFeatures from "./stages/ecology/features/index.js";
import ecologyPedology from "./stages/ecology/pedology/index.js";
import mapEcology from "./stages/ecology/projection/index.js";
import foundationPlates from "./stages/foundation/lithosphere/index.js";
import foundationMantle from "./stages/foundation/mantle/index.js";
import foundationCrust from "./stages/foundation/orogeny/index.js";
import foundationProjection from "./stages/foundation/projection/index.js";
import foundationTectonics from "./stages/foundation/tectonics/index.js";
import hydrologyClimateBaseline from "./stages/hydrology/climate/baseline/index.js";
import hydrologyClimateRefine from "./stages/hydrology/climate/refine/index.js";
import hydrologyHydrography from "./stages/hydrology/hydrography/index.js";
import mapHydrology from "./stages/hydrology/projection/index.js";
import mapRivers from "./stages/hydrology/rivers/index.js";
import morphologyCoasts from "./stages/morphology/coasts/index.js";
import mapElevation from "./stages/morphology/elevation/index.js";
import morphologyErosion from "./stages/morphology/erosion/index.js";
import morphologyFeatures from "./stages/morphology/features/index.js";
import morphologyIslands from "./stages/morphology/islands/index.js";
import mapMorphology from "./stages/morphology/projection/index.js";
import morphologyShelf from "./stages/morphology/shelf/index.js";
import placement from "./stages/placement/index.js";

const NAMESPACE = "mod-swooper-maps";

/** Stable recipe identity carried by every Swooper Standard config and run manifest. */
export const STANDARD_RECIPE_ID = "standard";

const stages = orderStandardStages({
  "foundation-mantle": foundationMantle,
  "foundation-lithosphere": foundationPlates,
  "foundation-tectonics": foundationTectonics,
  "foundation-orogeny": foundationCrust,
  "foundation-projection": foundationProjection,
  "morphology-coasts": morphologyCoasts,
  "morphology-erosion": morphologyErosion,
  "morphology-islands": morphologyIslands,
  "morphology-shelf": morphologyShelf,
  "hydrology-climate-baseline": hydrologyClimateBaseline,
  "hydrology-hydrography": hydrologyHydrography,
  "morphology-features": morphologyFeatures,
  "hydrology-climate-refine": hydrologyClimateRefine,
  "ecology-pedology": ecologyPedology,
  "ecology-biomes": ecologyBiomes,
  "map-morphology": mapMorphology,
  "map-hydrology": mapHydrology,
  "map-elevation": mapElevation,
  "map-rivers": mapRivers,
  "ecology-features": ecologyFeatures,
  "map-ecology": mapEcology,
  placement,
} as const);

/**
 * Standard recipe stages resolved into canonical manifest order for config derivation, runtime
 * compilation, and Studio generation.
 */
export const STANDARD_STAGES = stages;

export type StandardRecipeConfig = RecipePublicConfigOf<typeof stages>;
export type StandardRecipeCompiledConfig = CompiledRecipeConfigOf<typeof stages>;

const operations = collectOperations(
  foundationDomain,
  morphologyDomain,
  hydrologyDomain,
  ecologyDomain,
  placementDomain,
  resourcesDomain
);

/**
 * Complete Standard map-generation recipe consumed by generated maps, Studio, and diagnostics.
 * Its stage order and operation registry are closed over the canonical manifests above.
 */
const standardRecipe = createRecipe({
  id: STANDARD_RECIPE_ID,
  namespace: NAMESPACE,
  initialSetup: STANDARD_INITIAL_SETUP,
  stages,
  operations,
} as const);

/** The staged recipe owns its writes. Consumers receive the exact published plans. */
export const standardBinding = bindRecipe(standardRecipe, {
  projectedLakes: hydrography.projectedLakes,
  projectedRivers: hydrography.projectedRivers,
  startAssignment: starts.startAssignment,
});

export {
  createStandardInitialSetupInput,
  createUnavailableStandardInitialOptionEvidence,
  projectStandardInitialSetup,
  STANDARD_INITIAL_GAME_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_MAP_OPTION_DESCRIPTORS,
  STANDARD_INITIAL_PLAYER_OPTION_DESCRIPTORS,
} from "./initial-setup.js";
export type {
  Civ7MapGenerationSetupCapture,
  Civ7MapGenerationSetupCaptureInput,
  Civ7MapInfoSnapshot,
  Civ7PlayerSetupOptionEvidence,
  Civ7SetupOptionEvidence,
  Civ7SetupOptionEvidenceForDescriptor,
  Civ7SetupOptionEvidenceForDescriptors,
  Civ7SetupOptionUnavailableReason,
  Civ7SetupOptionValue,
  Civ7StartSlotCapacity,
  MapDefinition,
  MapInitialSetupProjection,
  MapLatitudeBounds,
  MapRecipeDefinition,
  MapRunCorrelation,
} from "./initial-setup.js";

export default standardRecipe;
