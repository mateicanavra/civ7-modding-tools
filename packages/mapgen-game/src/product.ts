import type { MapInfo, MapSizeId } from "@civ7/adapter";
import type {
  Civ7GameOptionDescriptor,
  Civ7MapOptionDescriptor,
  Civ7PlayerOptionDescriptor,
} from "@civ7/map-policy/setup";
import type { InspectionView } from "@civ7/mapgen-cartography";
import { type MapConfigEnvelope, snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import type { MapSetup, MapSetupInput } from "@civ7/mapgen-core";
import {
  assertRecipeBinding,
  type RecipeBinding,
  type RecipeProgram,
} from "@civ7/mapgen-core/authoring";
import type { captureCiv7MapGenerationSetup } from "./capture.js";
import { projectHostSetup, requireHostSetup } from "./host.js";
import type { Proposal } from "./plan.js";
import type { MapHostSetup, MapInitialSetupProjection } from "./setup.js";

type Metadata = Omit<MapConfigEnvelope, "config" | "recipe">;
type Declaration<Settings, Setup, Result, Inspection> = Metadata &
  Readonly<{
    authors: string;
    recipe: RecipeBinding<Settings, Setup, Result, Proposal>;
    inspection?: (setup: MapSetup, result: Result) => Inspection;
  }>;

// Catalogs erase recipe-specific types only when storing heterogeneous definitions.
// Each declaration still infers the settings, setup and results of its own binding.
export type MapDefinition<
  Settings = any,
  Setup = any,
  Result = any,
  Inspection = InspectionView | undefined,
> = Declaration<Settings, Setup, Result, Inspection> &
  Readonly<{
    select: (...args: [] | [input: unknown]) => MapProduct<Settings, Setup, Result, Inspection>;
    preset: (metadata?: Partial<Metadata>, edits?: Partial<Settings>) => MapConfigEnvelope;
  }>;

export type MapProduct<
  Settings = any,
  Setup = any,
  Result = any,
  Inspection = InspectionView | undefined,
> = Declaration<Settings, Setup, Result, Inspection> &
  Readonly<{
    envelope: MapConfigEnvelope;
    settings: Readonly<Settings>;
    compile: (
      facts: MapHostSetup | MapSetupInput
    ) => RecipeProgram<Settings, Setup, Result, Proposal>;
  }>;

type NativeFacts = MapSetupInput & {
  mapSizeId: MapSizeId;
  mapInfo: MapInfo;
  capture: typeof captureCiv7MapGenerationSetup;
};

const products = new WeakSet<object>();

/** @internal Native and packaging boundaries require the actual selected product. */
export function assertMapProduct(value: unknown): asserts value is MapProduct {
  if (typeof value !== "object" || !value || !products.has(value))
    throw new TypeError("Expected a selected map product");
}

/** The loader supplies only detached observations and the native evidence reader. */
export function compileNative(
  product: MapProduct,
  facts: NativeFacts
): ReturnType<MapProduct["compile"]> {
  assertMapProduct(product);
  return product.compile(facts);
}

/** Declare the final projection as an ordered Core step. */
export function mapEffect<World>(project: (world: World, setup: MapSetup) => Proposal) {
  return Object.freeze({ id: "realize-map" as const, project });
}

/** A definition owns exactly one Core binding. Only authored edits may resolve defaults. */
export function map<
  Settings,
  Setup,
  Result,
  Inspection = undefined,
  const M extends readonly Civ7MapOptionDescriptor[] = readonly [],
  const G extends readonly Civ7GameOptionDescriptor[] = readonly [],
  const P extends readonly Civ7PlayerOptionDescriptor[] = readonly [],
>(
  spec: Declaration<Settings, Setup, Result, Inspection> & {
    checkRelease?: (settings: Readonly<NoInfer<Settings>>) => void;
  } & (MapSetupInput extends Setup
      ? { initialSetup?: MapInitialSetupProjection<Setup, M, G, P> }
      : { initialSetup: MapInitialSetupProjection<Setup, M, G, P> })
): MapDefinition<Settings, Setup, Result, Inspection> {
  const {
    recipe,
    checkRelease,
    authors,
    inspection,
    id,
    name,
    description,
    sortIndex,
    latitudeBounds,
  } = spec;
  assertRecipeBinding(recipe);
  const projection = spec.initialSetup;
  if (!projection && !recipe.usesPhysicalSetup)
    throw new TypeError("Recipe requires an initialSetup projector");
  if (projection && typeof projection.project !== "function")
    throw new TypeError("Invalid initialSetup projector");
  const metadata = {
    id,
    name,
    description,
    sortIndex,
    latitudeBounds: Object.freeze({ ...latitudeBounds }),
  };
  const shared = { authors, recipe, inspection };
  function select(...args: [] | [input: unknown]): MapProduct<Settings, Setup, Result, Inspection> {
    const input = args.length
      ? args[0]
      : { ...metadata, recipe: recipe.id, config: recipe.defaults };
    const envelope = snapshotMapConfigEnvelope(input);
    if (!envelope || envelope.recipe !== recipe.id)
      throw Error("Invalid map file for " + recipe.id);
    const { latitudeBounds, config, recipe: _id, ...selection } = envelope;
    const { topLatitude, bottomLatitude } = latitudeBounds;
    if (topLatitude <= bottomLatitude) throw Error("Inverted map latitude");
    const settings = recipe.admit(config);
    checkRelease?.(settings);
    function compile(facts: MapHostSetup | MapSetupInput | NativeFacts) {
      if (
        facts.latitudeBounds.topLatitude !== topLatitude ||
        facts.latitudeBounds.bottomLatitude !== bottomLatitude
      )
        throw Error("Map file and setup latitude differ");
      const physical = {
        mapSeed: facts.mapSeed,
        dimensions: facts.dimensions,
        latitudeBounds: facts.latitudeBounds,
      };
      let setup: Setup;
      if ("options" in facts) {
        const host = requireHostSetup(facts);
        setup = projection ? projectHostSetup(facts, projection, host) : (host.physical as Setup);
      } else if ("capture" in facts && projection) {
        setup = projection.project(
          facts.capture({
            ...physical,
            mapSizeId: facts.mapSizeId,
            mapInfo: facts.mapInfo,
            requestedMapOptions: projection.requestedMapOptions,
            requestedGameOptions: projection.requestedGameOptions,
            requestedPlayerOptions: projection.requestedPlayerOptions,
          })
        );
      } else {
        if (
          projection ||
          (!("capture" in facts) &&
            ("mapSizeId" in facts || "gameSeed" in facts || "aliveMajorPlayerIds" in facts))
        )
          throw new TypeError("Map requires complete host setup");
        setup = physical as Setup;
      }
      return recipe.compile(setup, settings);
    }
    const product = Object.freeze({
      ...selection,
      latitudeBounds,
      ...shared,
      envelope,
      settings,
      compile,
    });
    products.add(product);
    return product;
  }
  function preset(overrides: Partial<Metadata> = {}, edits?: Partial<Settings>) {
    return select({
      ...metadata,
      ...overrides,
      recipe: recipe.id,
      config: edits === undefined ? recipe.defaults : recipe.resolve(edits),
    }).envelope;
  }
  return Object.freeze({ ...metadata, ...shared, select, preset });
}
