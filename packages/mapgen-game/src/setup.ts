import type { MapDimensions, MapInfo, MapSizeId } from "@civ7/adapter";
import { CIV7_STANDARD_MAP_SIZE_PRESETS, type Civ7MapInfo } from "@civ7/map-policy";
import type {
  Civ7GameOptionDescriptor,
  Civ7MapOptionDescriptor,
  Civ7PlayerOptionDescriptor,
  Civ7SetupOptionDescriptor,
  Civ7SetupOptionUnavailableReason,
} from "@civ7/map-policy/setup";

type MapSetupOptionDescriptor = Civ7MapOptionDescriptor;
type GameSetupOptionDescriptor = Civ7GameOptionDescriptor;
type PlayerSetupOptionDescriptor = Civ7PlayerOptionDescriptor;
type SetupOptionDescriptor =
  MapSetupOptionDescriptor | GameSetupOptionDescriptor | PlayerSetupOptionDescriptor;
type SetupOptionDescriptorForGroup<Group extends "Game" | "Map" | "Player"> = Group extends "Game"
  ? GameSetupOptionDescriptor
  : Group extends "Map"
    ? MapSetupOptionDescriptor
    : PlayerSetupOptionDescriptor;
type SetupOptionParameterId<Descriptor extends Civ7SetupOptionDescriptor> =
  Descriptor["parameterId"] & string;
type SetupOptionValueForDescriptor<Descriptor extends SetupOptionDescriptor> =
  Descriptor extends unknown
    ? Descriptor["cardinality"] extends "array"
      ? readonly string[]
      : Descriptor["valueKind"] extends "boolean"
        ? boolean
        : Descriptor["valueKind"] extends "integer"
          ? number
          : string
    : never;

/** Geographic bounds a map declaration may use to override Civ7's initialization bounds. */
export type MapLatitudeBounds = Readonly<{
  topLatitude: number;
  bottomLatitude: number;
}>;

/** Detached projection of Civ7's complete gameplay `GameInfo.Maps` row. */
export type Civ7MapInfoSnapshot = Readonly<Partial<Civ7MapInfo>>;

/** Portable authored option value exposed by Civ7's configuration getters. */
export type Civ7SetupOptionValue = boolean | number | string | readonly string[];

export type { Civ7SetupOptionUnavailableReason } from "@civ7/map-policy/setup";

/** Detached evidence whose key remains the authored Civ7 ParameterID. */
export type Civ7SetupOptionEvidence<
  Key extends string = string,
  Value extends Civ7SetupOptionValue = Civ7SetupOptionValue,
  UnavailableReason extends Civ7SetupOptionUnavailableReason = Civ7SetupOptionUnavailableReason,
> = Readonly<
  | {
      status: "available";
      key: Key;
      value: Value;
    }
  | {
      status: "unavailable";
      key: Key;
      reason: UnavailableReason;
    }
>;

/** Exact detached evidence for one generated setup-option descriptor. */
export type Civ7SetupOptionEvidenceForDescriptor<Descriptor extends SetupOptionDescriptor> =
  Descriptor extends SetupOptionDescriptor
    ? Civ7SetupOptionEvidence<
        SetupOptionParameterId<Descriptor>,
        SetupOptionValueForDescriptor<Descriptor>
      >
    : never;

/** Descriptor-position-preserving evidence for one requested setup-option tuple. */
export type Civ7SetupOptionEvidenceForDescriptors<
  Descriptors extends readonly SetupOptionDescriptor[],
> = Readonly<{
  [Index in keyof Descriptors]: Descriptors[Index] extends SetupOptionDescriptor
    ? Civ7SetupOptionEvidenceForDescriptor<Descriptors[Index]>
    : never;
}>;

/** Exact ordered option evidence captured for one alive Civ7 player identity. */
export type Civ7PlayerSetupOptionEvidence<
  Descriptors extends readonly PlayerSetupOptionDescriptor[],
> = Readonly<{
  playerId: number;
  options: Civ7SetupOptionEvidenceForDescriptors<Descriptors>;
}>;

/** Static placement-slot capacity declared by the resolved Civ7 map-info row. */
export type Civ7StartSlotCapacity = Readonly<{
  west: number;
  east: number;
  total: number;
}>;

/**
 * Inputs resolved by the map-script realization before Civ7 enters `GenerateMap`.
 */
export type Civ7MapGenerationSetupCaptureInput<
  MapOptions extends
    readonly SetupOptionDescriptorForGroup<"Map">[] = readonly SetupOptionDescriptorForGroup<"Map">[],
  GameOptions extends
    readonly SetupOptionDescriptorForGroup<"Game">[] = readonly SetupOptionDescriptorForGroup<"Game">[],
  PlayerOptions extends
    readonly SetupOptionDescriptorForGroup<"Player">[] = readonly SetupOptionDescriptorForGroup<"Player">[],
> = Readonly<{
  mapSeed: number;
  dimensions: Readonly<MapDimensions>;
  latitudeBounds: MapLatitudeBounds;
  mapSizeId: MapSizeId;
  mapInfo: MapInfo;
  requestedMapOptions: MapOptions;
  requestedGameOptions: GameOptions;
  requestedPlayerOptions: PlayerOptions;
}>;

/** Immutable one-shot setup evidence captured at the Civ7 `GenerateMap` boundary. */
export type Civ7MapGenerationSetupCapture<
  MapOptions extends
    readonly SetupOptionDescriptorForGroup<"Map">[] = readonly SetupOptionDescriptorForGroup<"Map">[],
  GameOptions extends
    readonly SetupOptionDescriptorForGroup<"Game">[] = readonly SetupOptionDescriptorForGroup<"Game">[],
  PlayerOptions extends
    readonly SetupOptionDescriptorForGroup<"Player">[] = readonly SetupOptionDescriptorForGroup<"Player">[],
> = Readonly<{
  mapSeed: number;
  gameSeed: number;
  dimensions: Readonly<MapDimensions>;
  latitudeBounds: MapLatitudeBounds;
  mapSizeId: MapSizeId;
  mapInfo: Civ7MapInfoSnapshot;
  aliveMajorPlayerIds: readonly number[];
  startSlotCapacity: Civ7StartSlotCapacity;
  options: Readonly<{
    map: Civ7SetupOptionEvidenceForDescriptors<MapOptions>;
    game: Civ7SetupOptionEvidenceForDescriptors<GameOptions>;
    player: readonly Civ7PlayerSetupOptionEvidence<PlayerOptions>[];
  }>;
}>;

/** Exact request and artifact identities required to correlate a Studio-generated map run. */
export type MapRunCorrelation = Readonly<{
  requestId: string;
  runArtifactId: string;
  canonicalConfigDigest: string;
  launchEnvelopeDigest: string;
  generationManifestDigest: string;
}>;

/**
 * Civ7 capture request and product projection for one recipe-owned initial setup authority.
 *
 * Generated option descriptors preserve authored ParameterID identity while declaring whether and
 * how Civ7's physical configuration can reconstruct each authored value. The projector consumes
 * detached capture evidence and must return the exact full setup input inferred from the recipe's
 * TypeBox authority.
 */
export type MapInitialSetupProjection<
  Setup,
  TMapOptions extends readonly MapSetupOptionDescriptor[] = readonly MapSetupOptionDescriptor[],
  TGameOptions extends readonly GameSetupOptionDescriptor[] = readonly GameSetupOptionDescriptor[],
  TPlayerOptions extends
    readonly PlayerSetupOptionDescriptor[] = readonly PlayerSetupOptionDescriptor[],
> = Readonly<{
  requestedMapOptions: TMapOptions;
  requestedGameOptions: TGameOptions;
  requestedPlayerOptions: TPlayerOptions;
  project: (
    capture: Civ7MapGenerationSetupCapture<TMapOptions, TGameOptions, TPlayerOptions>
  ) => Setup;
}>;

/** Explicit initial-state axes carried to the selected map without recipe-specific shape. */
export type MapHostSetup = Readonly<{
  mapSeed: number;
  gameSeed: number;
  mapSizeId: string;
  dimensions: Readonly<{ width: number; height: number }>;
  latitudeBounds: Readonly<{ topLatitude: number; bottomLatitude: number }>;
  aliveMajorPlayerIds: readonly number[];
  options: Readonly<{
    map: Readonly<Record<string, Civ7SetupOptionValue>>;
    game: Readonly<Record<string, Civ7SetupOptionValue>>;
    player: readonly Readonly<{
      playerId: number;
      options: Readonly<Record<string, Civ7SetupOptionValue>>;
    }>[];
  }>;
}>;

/** Size and total major-player limits for one local draft. Native slot eligibility is checked separately. */
export type StudioDraftSetup = Readonly<{
  sizes: readonly Readonly<{
    mapSizeId: string;
    dimensions: Readonly<MapDimensions>;
    minPlayers: number;
    defaultPlayers: number;
    maxPlayers: number;
  }>[];
}>;

/** JSON data for the editor and registered companion, derived from the same official rows. */
export const studioDraftSetup: StudioDraftSetup = Object.freeze({
  sizes: Object.freeze(
    CIV7_STANDARD_MAP_SIZE_PRESETS.map(
      ({ id, dimensions, minPlayers, defaultPlayers, maxPlayers }) =>
        Object.freeze({ mapSizeId: id, dimensions, minPlayers, defaultPlayers, maxPlayers })
    )
  ),
});

export function supportsStudioDraftSetup(
  setup: StudioDraftSetup | undefined,
  mapSizeId: string,
  playerCount: number
): boolean {
  const size = setup?.sizes.find((row) => row.mapSizeId === mapSizeId);
  return (
    !!size &&
    Number.isInteger(playerCount) &&
    playerCount >= size.minPlayers &&
    playerCount <= size.maxPlayers
  );
}
