import type { EngineAdapter, RiverDirection, RiverWriteIntent } from "@civ7/adapter";
import { forEachHexNeighborOddQWithDirection } from "@civ7/mapgen-core/lib/grid";
import type { Proposal } from "./plan.js";

const directions: readonly (readonly RiverDirection[])[] = [
  ["WEST", "EAST", "SOUTHEAST", "NORTHEAST", "SOUTHWEST", "NORTHWEST"],
  ["WEST", "EAST", "SOUTHWEST", "NORTHWEST", "SOUTHEAST", "NORTHEAST"],
];

export function riverPlan(
  a: Pick<EngineAdapter, "width" | "height" | "isWater" | "getTerrainType" | "getTerrainTypeIndex">,
  edges: NonNullable<Proposal["rivers"]>
) {
  const { width, height } = a;
  const peak = a.getTerrainTypeIndex("TERRAIN_MOUNTAIN");
  const sources = new Set(edges.map((e) => e.plot));
  if (sources.size !== edges.length) throw Error("Multiple river outlets for a tile");
  return edges.map(({ plot, receiver, riverClass }): RiverWriteIntent => {
    const x = plot % width,
      y = Math.floor(plot / width);
    const direction: RiverDirection[] = [];
    if (!Number.isSafeInteger(plot) || plot < 0 || plot >= width * height)
      throw Error("Invalid river tile");
    forEachHexNeighborOddQWithDirection(x, y, width, height, (u, v, d) => {
      if (
        u + width * v === receiver &&
        a.getTerrainType(u, v) !== peak &&
        (sources.has(receiver) || a.isWater(u, v))
      )
        direction.push(directions[y & 1][d]);
    });
    if (direction.length !== 1 || a.isWater(x, y) || a.getTerrainType(x, y) === peak)
      throw Error("River cannot reach " + receiver + " from " + plot);
    return { x, y, direction: direction[0], riverClass };
  });
}
