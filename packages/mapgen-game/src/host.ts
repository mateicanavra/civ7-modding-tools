import { createHeadlessAdapter } from "@civ7/adapter";
import { findCiv7StandardMapSizePreset } from "@civ7/map-policy";
import type {
  Civ7GameOptionDescriptor,
  Civ7MapOptionDescriptor,
  Civ7PlayerOptionDescriptor,
} from "@civ7/map-policy/setup";
import { createLabelRng } from "@civ7/mapgen-core";
import type {
  Civ7SetupOptionEvidence,
  Civ7SetupOptionEvidenceForDescriptors,
  Civ7SetupOptionValue,
  MapHostSetup,
  MapInitialSetupProjection,
} from "./setup.js";

function requireSize(mapSizeId: string) {
  const preset = findCiv7StandardMapSizePreset(mapSizeId);
  if (!preset) throw new TypeError("Map setup requires an official Civ7 map-size id: " + mapSizeId);
  return preset;
}

/** Use the same explicit physical inputs and roster as the selected program. */
export function createMapHeadlessAdapter(input: MapHostSetup) {
  const size = requireSize(input.mapSizeId);
  return createHeadlessAdapter({
    dimensions: input.dimensions,
    mapSizeId: size.id,
    mapInfo: size.mapInfo,
    aliveMajorPlayerIds: input.aliveMajorPlayerIds,
    rng: createLabelRng(input.mapSeed),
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
>(input: MapHostSetup, projection: MapInitialSetupProjection<Setup, M, G, P>) {
  const preset = requireSize(input.mapSizeId);
  return projection.project({
    mapSeed: input.mapSeed,
    gameSeed: input.gameSeed,
    mapSizeId: input.mapSizeId,
    dimensions: input.dimensions,
    latitudeBounds: input.latitudeBounds,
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
