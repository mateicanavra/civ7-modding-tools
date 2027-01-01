import { clamp } from "./geology.mjs";

// Walkable two-ring hinterland, plus the immediately accessible shores and peaks.
// Count distinct resources and routes, not just the yields under one settler.
export function neighborhood(g, land, i) {
  const home = land[i],
    reach = [i],
    rim = new Set(),
    seen = new Set(reach);
  const tags = new Map(),
    types = new Set();
  const tag = (k, v = 1) => {
    if (k) tags.set(k, (tags.get(k) || 0) + v);
  };
  let end = 0,
    links = 0,
    water = 0,
    soil = 0;
  for (let ring = 1; ring <= 2; ring++) {
    const start = end;
    end = reach.length;
    for (let a = start; a < end; a++)
      for (const j of g.tiles[reach[a]].neighbors) {
        const p = land[j];
        if (seen.has(j)) continue;
        seen.add(j);
        if (p.passable) {
          reach.push(j);
          if (ring === 1) links++;
        } else rim.add(j);
        if (p.passable || p.coast || p.river) {
          if (p.resource) types.add(p.resource);
          if (p.fresh) water++;
          if (p.passable) soil += p.soil;
        }
        for (const k of p.tags) tag(k, 1 / ring);
      }
  }
  for (const k of home.tags) tag(k);
  if (g.tiles[i].neighbors.some((j) => land[j].coast)) tag("harbor", 3);
  const room = 0.57 * clamp((reach.length - 4) / 12) + 0.43 * clamp(links / 5);
  const irrigated = home.fresh ? 0.92 : clamp(0.16 * water, 0, 0.58);
  const choice = clamp(types.size / 3);
  const access = (tags.has("harbor") ? 0.55 : 0) + (tags.has("river") ? 0.45 : 0);
  const productive = clamp(soil / 7);
  const merit = 0.32 * room + 0.22 * irrigated + 0.2 * choice + 0.14 * productive + 0.12 * access;
  return { i, tags, merit, room, links, water, resources: types.size, reachable: reach.length };
}

// Allocate the hardest region first. Bounded backtracking avoids tying up a
// scarce strait with one player's first choice. No partial plan is applied.
export function chooseSites(pool, distance, required, desired) {
  if (!pool.length || pool.some((p) => !p.length)) return null;
  const placed = [];
  let budget = 5000;
  function search(todo) {
    if (!todo.length) return placed.slice();
    if (--budget < 0) return null;
    const ranked = todo
      .map((zone) => {
        const options = [];
        for (const site of zone) {
          let d = desired;
          for (const other of placed) d = Math.min(d, distance(site.i, other.i));
          if (d < required) continue;
          options.push({
            site,
            score: site.score + 0.26 * clamp((d - required) / Math.max(1, desired - required)),
          });
        }
        return { zone, options };
      })
      .sort((a, b) => a.options.length - b.options.length);
    const { zone, options } = ranked[0];
    const rest = todo.filter((v) => v !== zone);
    for (const { site } of options.sort((a, b) => b.score - a.score || a.site.i - b.site.i)) {
      placed.push(site);
      const solution = search(rest);
      if (solution) return solution;
      placed.pop();
      if (budget < 0) return null;
    }
    return null;
  }
  return search(pool);
}
