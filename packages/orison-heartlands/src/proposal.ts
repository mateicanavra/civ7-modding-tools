import type { MapSetup } from "@civ7/mapgen-core";
import type { Proposal } from "@civ7/mapgen-game";
import { allocate } from "./model/deposits.mjs";
import { features } from "./model/ecology.mjs";
import { grid } from "./model/geology.mjs";
import { hex } from "./model/provenance.mjs";
import { hinterland, homelands, neighborhood } from "./model/starts.mjs";
import { chooseWonders } from "./model/wonders.mjs";
import type { World } from "./recipe.js";
import { surface } from "./surface.js";

const rock = ["Ocean", "Coast", "Flat", "Rough", "Mountainous", "Mountainous"] as const;
const life = ["Ocean", "Grassland", "Plains", "Tropical", "Desert", "Tundra"] as const;

/** Project the exact outputs of the physical model to the game's ordered effect. */
export function projectHeartlands(world: World, setup: MapSetup): Proposal {
  const c = surface(world),
    g = grid(setup);
  return {
    cell: (i) => ({
      region: c.terrain[i] === 0 ? -1 : c.region[i],
      terrain: rock[c.terrain[i]],
      biome: life[c.biome[i]],
      feature: c.terrain[i] === 5 ? "Volcano" : "None",
      elevation: c.height[i],
      rain: c.rain[i],
    }),
    rivers: g.tiles
      .filter((t) => c.channel[t.i])
      .map(({ i }) => ({
        plot: i,
        receiver: c.receiver[i],
        riverClass: c.channel[i] === 2 ? "NAVIGABLE" : "MINOR",
      })),
    cover: g.tiles
      .filter((t) => c.cover[t.i])
      .map(({ i }) => {
        const k = c.cover[i];
        return {
          plot: i,
          name: "FEATURE_" + features[k],
          water: k === 14 ? "lake" : k >= 11 && k <= 13 ? "marine" : undefined,
          nearRiver: k === 6 || k === 10,
        };
      }),
    wonders: (input) => chooseWonders(g, c, input.definitions, input.count, input),
    deposits: (input) => allocate(g, c, input.jobs, input),
    fertility: (p, i, base) =>
      p.passable
        ? base *
          (0.84 + 0.24 * (c.garden[i] / 255) + 0.1 * Number(p.fresh) + 0.11 * Number(!!p.resource))
        : base,
    seats({ plots, regions, wants, required, desired }) {
      const land = plots.map((p, i) => ({ ...p, soil: c.garden[i] / 255 }));
      const pool = regions.map((zone) =>
        zone.map((site) => ({
          ...hinterland(g, land, neighborhood(g, land, site.i)),
          ...site,
        }))
      );
      return (
        homelands(pool, wants, (i: number, j: number) => hex(g, i, j), required, desired)?.map(
          (p: { i: number }) => p.i
        ) ?? null
      );
    },
  };
}
