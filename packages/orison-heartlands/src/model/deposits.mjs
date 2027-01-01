import { clamp } from "./geology.mjs";

// The game declares the pool for this age, tile-class legality, landmass
// exclusivity and the budget. No native placement pass and no relocation.
const fields = {
  magmatic: "GOLD GOLD_DISTANT_LANDS COPPER TIN SILVER SILVER_DISTANT_LANDS OBSIDIAN",
  metamorphic: "JADE RUBIES MARBLE IRON DIAMONDS NICKEL LAPIS_LAZULI",
  sediments: "COAL OIL LIMESTONE KAOLIN CLAY PITCH",
  basin: "INCENSE SALT GYPSUM CAMELS DATES NITER",
  pasture: "HORSES HIDES WILD_GAME LLAMAS SHEEP CATTLE IVORY WOOL",
  woodland: "TEA SPICES FURS COCOA COFFEE HARDWOOD SILK CLOVES RUBBER QUININE",
  garden: "WINE SUGAR COTTON RICE WHEAT MAIZE TOBACCO TRUFFLES CITRUS MANGOS FLAX",
  upwelling: "FISH WHALES CRABS",
  reef: "PEARLS DYES TURTLES COWRIE",
};
const sources = new Map();
for (const key of Object.keys(fields))
  for (const r of fields[key].split(" ")) sources.set("RESOURCE_" + r, key);
function province(c, name, i) {
  const k = sources.get(name);
  if (!k) return 0.5;
  const v = c[k][i] / 255;
  if (k === "pasture")
    return name === "RESOURCE_LLAMAS" ? 0.45 * v + 0.55 * clamp(c.height[i] / 260) : v;
  if (k === "reef") return c.terrain[i] < 2 ? v : c.garden[i] / 255;
  if (k === "basin" && name === "RESOURCE_DATES") return v * 0.6 + 0.4 * c.waterTable[i];
  return v;
}

const districtOf = {
  magmatic: "cordillera",
  metamorphic: "craton",
  sediments: "silt",
  basin: "playa",
  pasture: "range",
  woodland: "grove",
  garden: "silt",
  upwelling: "banks",
  reef: "lagoon",
};
export function family(name) {
  if (
    ["RESOURCE_RUBIES", "RESOURCE_MARBLE", "RESOURCE_LAPIS_LAZULI", "RESOURCE_JADE"].includes(name)
  )
    return "marbles";
  return districtOf[sources.get(name)];
}
function potential(c, name, i) {
  const k = family(name);
  if (!k) return 0.5;
  const district = c[k][i] / 255;
  if (k === "cordillera" && /GOLD|TIN/.test(name))
    return Math.max(district, (0.65 * c.placer[i]) / 255 + 0.35 * district);
  if (k === "craton") return 0.86 * district + (0.14 * c.exposure[i]) / 255;
  if (name === "RESOURCE_LLAMAS") return 0.55 * district + 0.45 * clamp(c.height[i] / 310);
  return district;
}

export function allocate(g, c, plans, api) {
  const { n, tiles, noise } = g;
  const occupied = new Uint8Array(n),
    pressure = new Float32Array(n);
  const supplied = new Uint8Array(n);
  const reserved = new Set();
  const jobs = [];
  // More than one biome rule may admit a site; count each only once.
  for (const p of plans) {
    const candidates = [];
    for (const i of new Set(p.eligible)) {
      const { u, v } = tiles[i],
        fit = province(c, p.name, i);
      const variety = 0.065 * noise(u, v, 1.1, p.id + 885) + 0.12 * noise(u, v, 4.2, p.id + 1295);
      candidates.push({ i, fit, rank: 0.65 * fit + 0.61 * potential(c, p.name, i) + variety });
    }
    if (!candidates.length || p.count < 1) continue;
    jobs.push({ ...p, candidates, placed: 0, crowd: new Float32Array(n) });
  }
  const tally = {
    desired: 0,
    placed: 0,
    denied: 0,
    minimumShortfall: 0,
    missing: [],
    quality: 0,
    neutral: 0,
  };
  for (const j of jobs) tally.desired += j.count;
  const free = new Set(jobs);
  // Resolve landmass minima before spending shared capacity. Within each
  // round place the most constrained types first and protect unique slots.
  function choose(p, region, relax) {
    const options = p.candidates.filter(
      (a) =>
        !occupied[a.i] &&
        !reserved.has(p.id * n + a.i) &&
        (!region || api.region(a.i) === region) &&
        (relax || pressure[a.i] < 1)
    );
    const score = (a) =>
      a.rank -
      0.42 * pressure[a.i] -
      p.crowd[a.i] +
      (c.terrain[a.i] >= 2 && !supplied[a.i] ? 0.14 : 0);
    options.sort((a, b) => score(b) - score(a) || a.i - b.i);
    for (const { i, fit } of options) {
      if (!api.place(i, p.id)) {
        tally.denied++;
        reserved.add(p.id * n + i);
        continue;
      }
      occupied[i] = 1;
      // A regional export should not consume every nearby slot. Reserve
      // room for its companion resources and a second source of staples.
      const staple = p.name === "RESOURCE_IRON" || p.name === "RESOURCE_HORSES";
      const around = new Set([i]);
      let edge = [i];
      for (let ring = 1; ring <= (staple ? 6 : 3); ring++) {
        const next = [];
        for (const q of edge)
          for (const j of tiles[q].neighbors)
            if (!around.has(j)) {
              around.add(j);
              next.push(j);
              if (ring <= 3 && c.terrain[i] >= 2) supplied[j] = 1;
              p.crowd[j] += staple ? (0.39 * (7 - ring)) / 6 : 0.054 * (4 - ring);
            }
        edge = next;
      }
      for (const j of tiles[i].neighbors) {
        pressure[j] += 1;
        for (const k of tiles[j].neighbors) pressure[k] += 0.032;
      }
      p.placed++;
      tally.placed++;
      tally.quality += fit;
      tally.neutral += p.average;
      return true;
    }
    return false;
  }
  jobs.sort((a, b) => a.candidates.length / a.count - b.candidates.length / b.count || a.id - b.id);
  for (const p of jobs) {
    p.average = p.candidates.reduce((s, x) => s + x.fit, 0) / p.candidates.length;
    const byRegion = new Set(p.candidates.map((x) => api.region(x.i)).filter((x) => x > 0));
    for (const region of byRegion)
      for (let k = 0; k < p.minimum; k++) if (!choose(p, region, true)) tally.minimumShortfall++;
  }
  for (let relaxed = 0; relaxed < 2; relaxed++) {
    let moved;
    do {
      moved = false;
      for (const p of jobs)
        if (p.placed < p.count && free.has(p)) {
          if (choose(p, 0, relaxed)) moved = true;
          else free.delete(p);
        }
    } while (moved);
    for (const p of jobs) free.add(p);
  }
  for (const p of jobs) if (!p.placed) tally.missing.push(p.name);
  for (const key of ["quality", "neutral"])
    tally[key] = +(tally[key] / Math.max(1, tally.placed)).toFixed(3);
  return tally;
}
