import type { EngineAdapter } from "@civ7/adapter";
import { assignStartPositionsFromHexMap } from "/base-standard/maps/assign-starting-plots.js";
import {
  g_DesiredBufferBetweenMajorStarts as desired,
  g_RequiredBufferBetweenMajorStarts as required,
} from "/base-standard/maps/map-globals.js";
import * as resources from "/base-standard/maps/resource-placement-common.js";
import type { HexMap } from "/base-standard/scripts/hex-map.js";
import {
  CreateMajorPlayerAreas,
  CreatePlayerRegions,
} from "/base-standard/scripts/player-areas.js";
import { WrapType } from "/base-standard/scripts/voronoi-types.js";
import type { Civ7Adapter } from "./adapter.js";
import { placementPhase, resourceWriter, seatPlayers, wonderWriter } from "./outcomes.js";
import type { Plot, Proposal, ResourceJob, Wonder } from "./plan.js";

// Only embedded host observations absent from the generated script-module surface.
// Keep these private to the realization. The modules above use generated declarations.
type Table<T> = { lookup: (key: number) => T | undefined };
type Bias = { CivilizationType?: string; LeaderType?: string; Score: number } & Partial<
  Record<string, string | number>
>;
declare const GameInfo: {
  Resources: Table<{ ResourceType: string }> & Record<number, { ResourceType: string }>;
  Features: Table<{ FeatureClassType: string; FeatureType: string; PlacementClass?: string }>;
  Biomes: Table<{ BiomeType: string }>;
  Terrains: Table<{ TerrainType: string }>;
  Civilizations: Table<{ CivilizationType: string }>;
  Leaders: Table<{ LeaderType: string }>;
  Feature_NaturalWonders: Iterable<{
    FeatureType: string;
    PlaceFirst: boolean;
    $hash: number;
    PlacementPercentage?: number;
    Tiles: number;
    Direction: number;
  }>;
  [key: `StartBias${string}`]: ArrayLike<Bias> | undefined;
};
declare const Configuration: {
  getMapValue(key: "RequestedNaturalWonders"): ArrayLike<string | number> | undefined;
};
declare const Database: { makeHash(s: string): number };
declare const ResourceBuilder: {
  getGeneratedMapResources(minMarine: number): Parameters<typeof resources.prepareResourceSet>[0];
  canHaveResource(x: number, y: number, id: number, ignoreWeight: boolean): boolean;
};
declare const Players: {
  isHuman(id: number): boolean;
  get(id: number): { civilizationType: number; leaderType: number };
};
declare const StartPositioner: {
  getStartPositionScore(x: number, y: number, minArea?: number): number;
  getPlotFertilityForCoord(x: number, y: number): number;
  setStartPosition(plot: number, id: number): void;
};
declare const GameplayMap: {
  isFreshWater(x: number, y: number): boolean;
  isNaturalWonder(x: number, y: number): boolean;
  hasPlotTag(x: number, y: number, tag: number): boolean;
  getPlotDistance(x: number, y: number, u: number, v: number): number;
};
declare const AreaBuilder: { isAreaConnectedToOcean(id: number): boolean };
declare const MapRivers: { isRiverConnectedToOcean(i: number): boolean };

export function depositPolicy(a: EngineAdapter, run: NonNullable<Proposal["deposits"]>) {
  const pool = resources.prepareResourceSet(ResourceBuilder.getGeneratedMapResources(3));
  const ctx = resources.buildPlacementContext(a.width, a.height);
  const { metrics } = resources.buildBlueNoiseWindows(ctx, pool, {
    densityTarget: resources.DENSITY_TARGET,
    maxDensity: resources.MAX_DENSITY,
  });
  const jobs: ResourceJob[] = [];
  for (const id of pool.activeResourceIndices) {
    const groups = new Set<number>(),
      shore = new Set<number>();
    for (const row of pool.resolvedValidBiomes)
      if (row.resourceIdx === id && row.weight > 0)
        (row.adjacentToLand ? shore : groups).add(row.tileGroupId);
    const eligible: number[] = [];
    for (let i = 0; i < a.width * a.height; i++) {
      const type = ctx.tileIdCache[i];
      if (!groups.has(type) && !(ctx.adjToLandCache[i] && shore.has(type))) continue;
      if (
        resources.isResourceAllowedOnLandmass(
          pool.resourceAssignedLandmass[id],
          ctx.regionIdCache[i],
          resources.NUM_LANDMASS_GROUPS
        )
      )
        eligible.push(i);
    }
    const count = metrics.resourceDesiredCount[id];
    if (count > 0)
      jobs.push({
        id,
        name: GameInfo.Resources[id].ResourceType,
        eligible,
        count: Math.max(1, Math.round(count)),
        minimum: metrics.resourceMinimumPerLandmass[id],
      });
  }
  const place = resourceWriter(a, jobs, {
    canPlace: (x, y, id) => ResourceBuilder.canHaveResource(x, y, id, true),
    nameOf: (value) => GameInfo.Resources.lookup(value)?.ResourceType,
  });
  placementPhase((check) =>
    run({
      jobs,
      region: (i) => {
        check();
        return ctx.regionIdCache[i];
      },
      place: (i, id) => {
        check();
        return place(i, id);
      },
    })
  );
}

export function wonderPolicy(a: Civ7Adapter, count: number, run: NonNullable<Proposal["wonders"]>) {
  const requested = new Set(
    Array.from(Configuration.getMapValue("RequestedNaturalWonders") ?? [], (v) =>
      typeof v === "string" ? Database.makeHash(v) : v
    )
  );
  const definitions: Wonder[] = Array.from(GameInfo.Feature_NaturalWonders, (d) => ({
    type: d.FeatureType,
    first: !!d.PlaceFirst,
    requested: requested.has(d.$hash),
    chance: d.PlacementPercentage ?? 100,
    chanceRoll: a.getRandomNumber(100, "Map wonder availability"),
    roll: a.getRandomNumber(100000, "Map wonder order"),
    key: d.$hash,
    direction: d.Direction,
    size: d.Tiles,
  }));
  definitions.forEach((d) => Object.freeze(d));
  const stamp = wonderWriter(a.width, a.height, definitions, count, ({ x, y }, d) => {
    const feature = GameInfo.Features.lookup(d.key);
    if (feature && feature.FeatureType !== d.type)
      throw Error("Inconsistent wonder identity: " + d.type);
    const outcome = a.placeNaturalWonder(x, y, d.key, d.direction, undefined, {
      type: d.type,
      size: d.size,
      placementClass: feature?.PlacementClass,
      nameOf: (id) => GameInfo.Features.lookup(id)?.FeatureType,
    });
    if (outcome.status === "rejected" && outcome.reason === "readback-mismatch")
      throw Error("Wonder footprint differs: " + d.type);
    return outcome.status === "placed";
  });
  placementPhase((check) =>
    run({
      definitions,
      count,
      distance: (p, q) => {
        check();
        return GameplayMap.getPlotDistance(p.x, p.y, q.x, q.y);
      },
      accept: ({ x, y }, d) => {
        check();
        return a.canHaveFeatureParam(x, y, {
          Feature: d.key,
          Direction: d.direction,
          Elevation: a.getElevation(x, y),
        });
      },
      stamp: (p, d) => {
        check();
        return stamp(p, d);
      },
    })
  );
}

function land(a: EngineAdapter, i: number): Plot {
  const x = i % a.width,
    y = Math.floor(i / a.width);
  const nav = a.isNavigableRiver(x, y),
    water = a.isWater(x, y),
    lake = a.isLake(x, y),
    coast = water && !lake && !nav;
  const river = nav || a.isRiver(x, y),
    wonder = GameplayMap.isNaturalWonder(x, y);
  const resource = GameInfo.Resources.lookup(a.getResourceType(x, y))?.ResourceType;
  const area = coast ? a.getAreaId(x, y) : -1;
  const tags = [
    resource,
    GameInfo.Terrains.lookup(a.getTerrainType(x, y))?.TerrainType,
    GameInfo.Biomes.lookup(a.getBiomeType(x, y))?.BiomeType,
    GameInfo.Features.lookup(a.getFeatureType(x, y))?.FeatureClassType,
    river && "river",
    GameplayMap.hasPlotTag(x, y, a.getPlotTagId("ISLAND")) && "island",
    lake && "lake",
    wonder && "wonder",
  ].filter((s): s is string => !!s);
  return {
    passable: !(water || nav || wonder || a.isMountain(x, y)),
    coast,
    river,
    nav,
    resource,
    tags,
    ocean: nav
      ? MapRivers.isRiverConnectedToOcean(i)
      : area >= 0 && AreaBuilder.isAreaConnectedToOcean(area),
    fresh: GameplayMap.isFreshWater(x, y),
  };
}
function preferences(id: number) {
  const player = Players.get(id);
  const civ = GameInfo.Civilizations.lookup(player.civilizationType)?.CivilizationType;
  const leader = GameInfo.Leaders.lookup(player.leaderType)?.LeaderType;
  const wants: [string, number][] = [];
  for (const [key, tag] of Object.entries({
    Biomes: "BiomeType",
    Terrains: "TerrainType",
    Resources: "ResourceType",
    FeatureClasses: "FeatureClassType",
    AdjacentToCoasts: "harbor",
    Rivers: "river",
    Lakes: "lake",
    Islands: "island",
    NaturalWonders: "wonder",
  })) {
    const table = GameInfo[`StartBias${key}`];
    if (!table) continue;
    for (const row of Array.from(table)) {
      if ((civ && row.CivilizationType === civ) || (leader && row.LeaderType === leader))
        wants.push([String(row[tag] || tag), Number(row.Score) || 0]);
    }
  }
  return wants;
}
export function settle(a: EngineAdapter, world: HexMap, proposal: Proposal) {
  const { width, height } = a;
  const ids = a.getAliveMajorIds();
  if (!ids.length) throw Error("No major players");
  const plots =
    proposal.seats || proposal.fertility
      ? Array.from({ length: width * height }, (_, i) => land(a, i))
      : [];
  a.recalculateFertility();
  const regions = CreatePlayerRegions(world, ids.length);
  CreateMajorPlayerAreas(
    world,
    regions,
    (t) => {
      const { x, y } = t.coord,
        i = x + y * width,
        base = StartPositioner.getPlotFertilityForCoord(x, y);
      return proposal.fertility?.(plots[i], i, base) ?? base;
    },
    { wrap: WrapType.WrapX, width }
  );
  let chosen: number[] | null = null;
  if (proposal.seats && ids.length <= 16 && ids.filter((id) => Players.isHuman(id)).length <= 1) {
    const areas = ids.map(() => [] as { i: number; native: number; region: number }[]);
    for (const row of world.getTiles())
      for (const t of row) {
        const { x, y } = t.coord,
          i = x + y * width,
          region = t.majorPlayerRegionId;
        if (!areas[region] || !plots[i].passable) continue;
        const native = StartPositioner.getStartPositionScore(x, y, undefined);
        if (native > 0 && Number.isFinite(native)) areas[region].push({ i, region, native });
      }
    const eligible = new Set(areas.flatMap((zone) => zone.map((site) => site.i)));
    chosen = proposal.seats({
      plots,
      regions: areas,
      wants: ids.map(preferences),
      required,
      desired,
    });
    if (chosen && !chosen.every((i) => eligible.has(i))) throw Error("Ineligible starting tile");
  }
  if (typeof StartPositioner.setStartPosition !== "function")
    throw Error("Start assignment unavailable");
  return seatPlayers(ids, chosen, width * height, required, {
    distance: (i, j) =>
      GameplayMap.getPlotDistance(
        i % width,
        Math.floor(i / width),
        j % width,
        Math.floor(j / width)
      ),
    place: (i, id) => a.setStartPosition(i, id),
    fallback: () => assignStartPositionsFromHexMap(world),
  });
}
