import type { MapSetup } from "@civ7/mapgen-core";
import type { Forecast } from "./forecast.js";
import { features } from "./model/ecology.mjs";
import { provinces } from "./model/provenance.mjs";
import { surface, type World } from "./recipe.js";

const byte = (n: number) => Math.round(255 * Math.min(1, Math.max(0, n)));
/** Project south-origin, row-major cells onto the atlas scales. Markers require a forecast. */
export function atlas(setup: MapSetup, world: World, forecast?: Forecast) {
  const c = surface(world),
    { crust, catchments: h, uplands } = world;
  const cells = Array.from(c.terrain, (t, i) => {
    const district = provinces.reduce((a, b) => (c[b][i] > c[a][i] ? b : a));
    return {
      ground: ["ocean", "coast", "flat", "hill", "mountain", "mountain"][t],
      biome: ["marine", "grassland", "plains", "tropical", "desert", "tundra"][c.biome[i]],
      feature: features[c.cover[i]].toLowerCase(),
      peak: t >= 4,
      volcano: t === 5,
      river: c.channel[i],
      to: c.channel[i] ? c.receiver[i] : undefined,
      stress: byte(crust.compression[i]),
      earlyLand: !!uplands.land[i],
      ice: byte(h.scour[i] / 75),
      rainModel: c.rain[i],
      dry: byte(h.driest[i] * 16),
      silt: byte(Math.log1p(h.sediment[i]) / 4),
      runoff: c.contributing[i],
      green: c.woodland[i],
      district,
      power: c[district][i],
      resource: forecast?.placed.get(i)?.slice("RESOURCE_".length).toLowerCase(),
    };
  });
  return {
    ...setup.dimensions,
    wrap: true,
    cells,
    founders: forecast?.seats.map((seat) => ({ index: seat.i })) ?? [],
  };
}
