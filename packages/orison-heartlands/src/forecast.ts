import type { MapSetup } from "@civ7/mapgen-core";
import { grid } from "./model/geology.mjs";
import { plans, previewSettlements, simulate, substrate } from "./model/preview.mjs";
import { forecastPolicy } from "./policy.js";
import { surface, type World } from "./recipe.js";

export { atlas } from "./atlas.js";

/** Estimated Frontiers budgets and ten sample civilizations for offline comparison. */
export const forecast = forecastPolicy(
  ["EGYPT", "GREECE", "HAN", "KHMER", "MAYA", "PERSIA", "ROME", "AKSUM", "MISSISSIPPIAN", "MAURYA"],
  {
    RESOURCE_CAMELS: 11,
    RESOURCE_CLAY: 4,
    RESOURCE_COTTON: 8,
    RESOURCE_COWRIE: 6,
    RESOURCE_CRABS: 16,
    RESOURCE_DYES: 16,
    RESOURCE_FISH: 28,
    RESOURCE_FLAX: 12,
    RESOURCE_GOLD: 8,
    RESOURCE_GYPSUM: 14,
    RESOURCE_HARDWOOD: 16,
    RESOURCE_HIDES: 4,
    RESOURCE_HORSES: 6,
    RESOURCE_INCENSE: 5,
    RESOURCE_IRON: 12,
    RESOURCE_IVORY: 28,
    RESOURCE_JADE: 5,
    RESOURCE_KAOLIN: 5,
    RESOURCE_LIMESTONE: 11,
    RESOURCE_LLAMAS: 5,
    RESOURCE_MANGOS: 6,
    RESOURCE_MARBLE: 5,
    RESOURCE_PEARLS: 18,
    RESOURCE_RUBIES: 7,
    RESOURCE_SALT: 8,
    RESOURCE_SILK: 11,
    RESOURCE_SILVER: 9,
    RESOURCE_TIN: 8,
    RESOURCE_TURTLES: 28,
    RESOURCE_WILD_GAME: 13,
    RESOURCE_WINE: 6,
    RESOURCE_WOOL: 3,
  }
);

/** Proposals for the sample roster, indexed by plot and ordered by sample player. */
export type Forecast = Readonly<{
  placed: ReadonlyMap<number, string>;
  tally: Readonly<{
    desired: number;
    placed: number;
    denied: number;
    minimumShortfall: number;
    missing: readonly string[];
    quality: number;
    neutral: number;
  }>;
  seats: readonly Readonly<{
    i: number;
    player: number;
    region: number;
    style: string;
    score: number;
  }>[];
}>;

/** Estimate deposits and starts on an existing world without writing game state. */
export function preview(setup: MapSetup, world: World): Forecast {
  const g = grid(setup),
    c = surface(world);
  const { placed, tally } = simulate(g, c, plans(g, c, forecast.goods));
  const seats = previewSettlements(g, c, substrate(g, c, placed), forecast.needs);
  return { placed, tally, seats };
}
