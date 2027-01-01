import { createHeadlessAdapter } from "@civ7/adapter";
import { findCiv7StandardMapSizePreset } from "@civ7/map-policy";
import {
  assessCiv7SignedIntSeed,
  type Civ7GameOptionDescriptor,
  type Civ7MapOptionDescriptor,
  type Civ7PlayerOptionDescriptor,
} from "@civ7/map-policy/setup";
import { admitMapSetup, createLabelRng } from "@civ7/mapgen-core";
import type {
  Civ7SetupOptionEvidence,
  Civ7SetupOptionEvidenceForDescriptors,
  Civ7SetupOptionValue,
  MapHostSetup,
  MapInitialSetupProjection,
} from "./setup.js";

/** Validate the host envelope even when a recipe consumes only the physical setup. */
export function requireHostSetup(input: MapHostSetup) {
  const { mapSizeId, dimensions, mapSeed, latitudeBounds, aliveMajorPlayerIds: ids } = input;
  const preset = findCiv7StandardMapSizePreset(mapSizeId);
  if (!preset) throw new TypeError("Map setup requires an official Civ7 map-size id: " + mapSizeId);
  const physical = admitMapSetup({ mapSeed, dimensions, latitudeBounds });
  if (
    dimensions.width !== preset.dimensions.width ||
    dimensions.height !== preset.dimensions.height
  )
    throw new RangeError(
      `${mapSizeId} requires ${preset.dimensions.width}×${preset.dimensions.height} tiles`
    );
  if (!assessCiv7SignedIntSeed(input.gameSeed).ok)
    throw new TypeError("Game seed must be a signed 32-bit integer");
  if (!Array.isArray(ids) || !(ids.length >= preset.minPlayers && ids.length <= preset.maxPlayers))
    throw new RangeError(
      `${mapSizeId} requires ${preset.minPlayers}–${preset.maxPlayers} major players`
    );
  const players = input.options?.player;
  if (!Array.isArray(players) || players.length !== ids.length)
    throw new TypeError("Player options must match the active roster");
  const seen = new Set<number>();
  for (const [index, id] of ids.entries()) {
    if (!Number.isInteger(id) || id < 0 || id > 63 || seen.has(id))
      throw new TypeError("Major player IDs must be unique integers from 0 to 63");
    if (players[index]?.playerId !== id)
      throw new TypeError("Player options must follow the active roster order");
    seen.add(id);
  }
  return { preset, physical };
}

/** Use the same explicit physical inputs and roster as the selected program. */
export function createMapHeadlessAdapter(input: MapHostSetup) {
  const { preset: size, physical } = requireHostSetup(input);
  return createHeadlessAdapter({
    dimensions: physical.dimensions,
    mapSizeId: size.id,
    mapInfo: size.mapInfo,
    aliveMajorPlayerIds: input.aliveMajorPlayerIds,
    rng: createLabelRng(physical.mapSeed),
  });
}

type SetupOptionDescriptor =
  Civ7GameOptionDescriptor | Civ7MapOptionDescriptor | Civ7PlayerOptionDescriptor;

function projectOptionEvidence<const Descriptors extends readonly SetupOptionDescriptor[]>(
  descriptors: Descriptors,
  values: Readonly<Record<string, Civ7SetupOptionValue>>
): Civ7SetupOptionEvidenceForDescriptors<Descriptors> {
  const evidence = descriptors.map((descriptor): Civ7SetupOptionEvidence => {
    const { parameterId } = descriptor;
    if (!Object.hasOwn(values, parameterId)) {
      return Object.freeze({
        status: "unavailable",
        key: parameterId,
        reason: "value-unavailable",
      });
    }
    const value = values[parameterId]!;
    return isSetupOptionValueForDescriptor(value, descriptor)
      ? Object.freeze({ status: "available", key: parameterId, value })
      : Object.freeze({
          status: "unavailable",
          key: parameterId,
          reason: "value-not-snapshotable",
        });
  });
  // Array.map preserves the generated descriptor tuple's order and cardinality.
  return Object.freeze(evidence) as Civ7SetupOptionEvidenceForDescriptors<Descriptors>;
}

function isSetupOptionValueForDescriptor(
  value: Civ7SetupOptionValue,
  descriptor: SetupOptionDescriptor
): boolean {
  if (descriptor.cardinality === "array") {
    return Array.isArray(value) && value.every((entry) => typeof entry === "string");
  }
  if (descriptor.valueKind === "boolean") return typeof value === "boolean";
  if (descriptor.valueKind === "integer")
    return typeof value === "number" && Number.isSafeInteger(value);
  return typeof value === "string";
}

export function projectHostSetup<
  Setup,
  M extends readonly Civ7MapOptionDescriptor[],
  G extends readonly Civ7GameOptionDescriptor[],
  P extends readonly Civ7PlayerOptionDescriptor[],
>(
  input: MapHostSetup,
  projection: MapInitialSetupProjection<Setup, M, G, P>,
  { preset, physical }: ReturnType<typeof requireHostSetup>
) {
  return projection.project({
    ...physical,
    gameSeed: input.gameSeed,
    mapSizeId: preset.id,
    mapInfo: preset.mapInfo,
    startSlotCapacity: {
      west: preset.mapInfo.PlayersLandmass1,
      east: preset.mapInfo.PlayersLandmass2,
      total: preset.mapInfo.PlayersLandmass1 + preset.mapInfo.PlayersLandmass2,
    },
    aliveMajorPlayerIds: input.aliveMajorPlayerIds,
    options: {
      map: projectOptionEvidence(projection.requestedMapOptions, input.options.map),
      game: projectOptionEvidence(projection.requestedGameOptions, input.options.game),
      player: input.options.player.map(({ playerId, options }) =>
        Object.freeze({
          playerId,
          options: projectOptionEvidence(projection.requestedPlayerOptions, options),
        })
      ),
    },
  });
}
