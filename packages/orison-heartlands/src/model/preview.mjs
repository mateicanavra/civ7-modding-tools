import { allocate } from "./deposits.mjs";
import { features } from "./ecology.mjs";
import { regions } from "./geology.mjs";
import { hex } from "./provenance.mjs";
import { hinterland, homelands, neighborhood } from "./starts.mjs";

// Shared by the offline comparisons and field atlas. These are proposals,
// without Civ's runtime fertility, landmass exclusions or placement checks.
export function plans(g, c, goods) {
  const slots = new Map();
  for (const { i, neighbors } of g.tiles) {
    if (c.channel[i] === 2 || c.terrain[i] >= 4) continue;
    if (c.terrain[i] === 1 && !neighbors.some((j) => c.terrain[j] >= 2)) continue;
    const key =
      ["OCEAN", "COAST", "FLAT", "HILL"][c.terrain[i]] +
      ":" +
      ["MARINE", "GRASSLAND", "PLAINS", "TROPICAL", "DESERT", "TUNDRA"][c.biome[i]] +
      ":" +
      features[c.cover[i]];
    if (!slots.has(key)) slots.set(key, []);
    slots.get(key).push(i);
  }
  return goods
    .map(({ name, id, count, minimum, slots: allowed }) => {
      const eligible = [...new Set(allowed.flatMap((key) => slots.get(key) ?? []))];
      if (!Number.isInteger(minimum) || minimum < 0) throw Error("Missing minimum for " + name);
      const groups = new Set(eligible.map((i) => c.region[i]).filter(Boolean)).size;
      return {
        id,
        name,
        eligible,
        minimum,
        count: Math.min(eligible.length, Math.max(minimum * groups, count)),
      };
    })
    .filter((p) => p.count > 0);
}

export function simulate(g, c, jobs, allocator = allocate) {
  const names = new Map(jobs.map((p) => [p.id, p.name]));
  const placed = new Map();
  const tally = allocator(g, c, jobs, {
    region: (i) => c.region[i],
    place(i, id) {
      if (placed.has(i) || !jobs.find((p) => p.id === id).eligible.includes(i))
        throw Error("Invalid deposit proposal");
      placed.set(i, names.get(id));
      return true;
    },
  });
  if (tally.placed !== placed.size) throw Error("Deposit count mismatch");
  return { placed, tally };
}

export function substrate(g, c, resources) {
  const water = regions(
    c.terrain.map((x) => x < 2),
    g.tiles
  );
  const open = new Set(water[0]);
  const sea = (i) => {
    while (c.channel[i] === 2) i = c.receiver[i];
    return open.has(i);
  };
  return g.tiles.map(({ i, neighbors }) => {
    const nav = c.channel[i] === 2,
      river = !!c.channel[i];
    const tags = [
      [
        "BIOME_MARINE",
        "BIOME_GRASSLAND",
        "BIOME_PLAINS",
        "BIOME_TROPICAL",
        "BIOME_DESERT",
        "BIOME_TUNDRA",
      ][c.biome[i]],
      nav
        ? "TERRAIN_NAVIGABLE_RIVER"
        : [
            "TERRAIN_OCEAN",
            "TERRAIN_COAST",
            "TERRAIN_FLAT",
            "TERRAIN_HILL",
            "TERRAIN_MOUNTAIN",
            "TERRAIN_MOUNTAIN",
          ][c.terrain[i]],
      river && "river",
      c.cover[i] > 0 && c.cover[i] <= 5 && "FEATURE_CLASS_VEGETATED",
      c.terrain[i] === 2 && river && !c.cover[i] && "FEATURE_CLASS_FLOODPLAIN",
      resources.get(i),
    ].filter(Boolean);
    return {
      passable: c.terrain[i] >= 2 && c.terrain[i] < 4 && !nav,
      coast: c.terrain[i] === 1 && open.has(i),
      ocean: sea(i),
      lake: c.terrain[i] < 2 && !open.has(i),
      river,
      nav,
      tags,
      fresh: river || neighbors.some((j) => c.channel[j] || (c.terrain[j] < 2 && !open.has(j))),
      resource: resources.get(i),
      soil: c.garden[i] / 255,
    };
  });
}
// Shared test fixture, not a simulation of Civ's fertility score or its region algorithm.
function build(g, c, land, count) {
  const eligible = g.tiles.filter((t) => land[t.i].passable && c.region[t.i] > 0);
  if (eligible.length < count) return [];
  const centers = [];
  while (centers.length < count) {
    let best = -1,
      at;
    for (const { i } of eligible) {
      const d = centers.length ? Math.min(...centers.map((j) => hex(g, i, j))) : 4;
      const score =
        d * (0.55 + 0.25 * land[i].soil + 0.1 * land[i].fresh + 0.1 * (c.biome[i] <= 3));
      if (score > best) {
        best = score;
        at = i;
      }
    }
    centers.push(at);
  }
  const pool = centers.map(() => []);
  for (const { i } of eligible) {
    const zone = centers.reduce((k, t, p) => (hex(g, i, t) < hex(g, i, centers[k]) ? p : k), 0);
    const site = neighborhood(g, land, i);
    const native =
      1 +
      land[i].soil +
      0.6 * Number(land[i].fresh) +
      site.reachable * 0.05 +
      0.19 * site.resources +
      0.2 * Number(c.biome[i] <= 3);
    pool[zone].push({ ...site, native, region: zone });
  }
  for (const zone of pool) {
    const top = Math.max(...zone.map((s) => s.native));
    for (const s of zone) s.score = (0.57 * s.native) / top + 0.43 * s.merit;
  }
  return pool;
}

export function previewSettlements(g, c, land, needs) {
  const candidates = build(g, c, land, needs.length).map((zone) =>
    zone.map((s) => hinterland(g, land, s))
  );
  return homelands(candidates, needs, (a, b) => hex(g, a, b), 6, 12) ?? [];
}
