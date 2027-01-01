import { family } from "./deposits.mjs";
import { clamp } from "./geology.mjs";
import { hex } from "./provenance.mjs";
import { chooseSites, neighborhood } from "./sites.mjs";

export { neighborhood };

// Trace land routes to potential second settlements. Seaborne trade and
// river frontage are separate assets, never extra walkable farmland.
export function hinterland(g, land, site) {
  const { i, tags } = site;
  const shore = g.tiles[i].neighbors.filter((j) => land[j].ocean);
  if (shore.length) tags.set("harbor", 3);
  else tags.delete("harbor");
  const seen = new Set([i]),
    queue = [i],
    towns = [];
  let soil = 0,
    mines = 0,
    wood = 0,
    plain = 0,
    river = 0,
    coast = 0,
    rough = 0,
    paths = 0;
  const deposits = new Set();
  for (let ring = 1, head = 0; ring <= 6; ring++) {
    const end = queue.length;
    for (; head < end; head++)
      for (const j of g.tiles[queue[head]].neighbors) {
        if (seen.has(j)) continue;
        seen.add(j);
        const p = land[j];
        if (ring <= 3) {
          if (p.nav) river += 1;
          else if (p.river) river += 0.43;
          if (p.coast && p.ocean) coast++;
          if (p.tags.includes("TERRAIN_HILL") || p.tags.includes("TERRAIN_MOUNTAIN")) rough++;
          if (p.tags.includes("TERRAIN_FLAT")) plain++;
          if (p.tags.includes("FEATURE_CLASS_VEGETATED")) wood++;
        }
        if (!p.passable) continue;
        queue.push(j);
        if (ring <= 4) {
          soil += p.soil;
          if (p.resource) {
            deposits.add(p.resource);
            if (["craton", "marbles", "cordillera"].includes(family(p.resource))) mines++;
          }
        }
        if (ring >= 4 && hex(g, i, j) >= 4) {
          paths++;
          if (!p.fresh || g.tiles[j].neighbors.filter((k) => land[k].passable).length < 3) continue;
          // Two fertile adjacent plots are one opportunity, not two towns.
          if (towns.every((k) => hex(g, k, j) >= 4)) towns.push(j);
        }
      }
  }
  const expansion = 0.52 * clamp(paths / 32) + 0.48 * clamp(towns.length / 3);
  const styles = {
    estuary: shore.length ? clamp(0.36 + 0.1 * river + 0.05 * coast) : 0,
    maritime: shore.length ? clamp(0.47 + 0.065 * coast + 0.075 * shore.length) : 0,
    riverland: clamp(0.13 * river + 0.25 * clamp(soil / 18) + 0.12 * Number(land[i].fresh)),
    highland: clamp(0.048 * rough + 0.135 * mines),
    woodland: clamp(0.061 * wood + 0.04 * deposits.size),
    breadbasket: clamp(0.023 * plain + 0.017 * soil + 0.07 * towns.length),
  };
  const style = Object.keys(styles).sort((a, b) => styles[b] - styles[a])[0];
  return {
    ...site,
    expansion,
    style,
    styles,
    towns: towns.length,
    paths,
    trade: deposits.size,
    fresh: !!land[i].fresh,
    ocean: !!shore.length,
  };
}

function affinity(site, wants) {
  let hits = 0,
    weight = 0;
  for (const [k, w] of wants) {
    const value = site.tags.get(k) || 0;
    const scarce = k === "harbor" || k === "wonder" || k === "lake" || k.startsWith("RESOURCE_");
    const amount = scarce
      ? Math.min(1, value)
      : Math.sqrt(clamp(value / (k === "TERRAIN_NAVIGABLE_RIVER" ? 2.5 : 6)));
    hits += w * amount;
    weight += Math.abs(w);
  }
  return hits / Math.max(1, weight);
}

// Solve a full player-to-region matching before choosing plots. A region
// is worth its best available site for *that* player, not its generic winner.
function assign(values) {
  const n = values.length,
    memo = new Float64Array(1 << n).fill(NaN),
    pick = new Int16Array(1 << n);
  function best(mask, p) {
    if (p === n) return 0;
    if (!Number.isNaN(memo[mask])) return memo[mask];
    let max = -Infinity;
    for (let k = 0; k < n; k++)
      if (!(mask & (1 << k))) {
        const score = values[p][k] + best(mask | (1 << k), p + 1);
        if (score > max) {
          max = score;
          pick[mask] = k;
        }
      }
    return (memo[mask] = max);
  }
  best(0, 0);
  let mask = 0;
  return values.map(() => {
    const k = pick[mask];
    mask |= 1 << k;
    return k;
  });
}
export function homelands(pool, wants, distance, required, desired) {
  if (
    !pool.length ||
    pool.length > 16 ||
    pool.length !== wants.length ||
    pool.some((zone) => !zone.length)
  )
    return null;
  const regions = pool.map((options) => {
    const best = Math.max(...options.map((s) => s.native));
    return options.map((s) => {
      const relative = s.native / best;
      const base =
        0.34 * relative +
        0.23 * s.merit +
        0.14 * s.expansion +
        0.087 * Number(s.fresh) +
        0.06 * clamp(s.trade / 5) +
        0.1 * s.styles[s.style] +
        0.04 * clamp(s.towns / 2);
      return { ...s, relative, base };
    });
  });
  const ranked = wants.map((bias, player) =>
    regions.map((options) =>
      options
        .map((s) => {
          const fit = affinity(s, bias);
          return { ...s, player, fit, score: s.base + 0.26 * fit };
        })
        .sort((a, b) => b.score - a.score || a.i - b.i)
    )
  );
  const gates = [
    (s) => s.relative >= 0.68 && s.reachable >= 8 && s.towns >= 1 && s.fresh && s.resources > 0,
    (s) => s.relative >= 0.55 && s.reachable >= 7 && (s.fresh || s.ocean) && s.paths >= 6,
    (s) => s.relative >= 0.42 && s.links >= 2,
    () => true,
  ];
  // Retain the strongest feasible floor in each region before relaxing
  // the whole table. Do not fall below the engine's spacing rule.
  const initial = regions.map((zone) => gates.findIndex((gate) => zone.some(gate)));
  for (let relax = 0; relax < gates.length; relax++) {
    const choices = ranked.map((zones) =>
      zones.map((zone, k) => zone.filter(gates[Math.min(3, initial[k] + relax)]))
    );
    const assignment = assign(choices.map((zones) => zones.map((zone) => zone[0].score)));
    const table = assignment.map((k, p) => choices[p][k]);
    for (let guard = Math.min(required + 3, desired); guard >= required; guard--) {
      const solution = chooseSites(table, distance, guard, desired);
      if (!solution) continue;
      const result = solution.sort((a, b) => a.player - b.player);
      // Improve the weakest seat first, checking every other seat for
      // spacing. Redundant economic niches break otherwise close ties.
      for (let round = 0; round < 2; round++)
        for (const { player } of result.slice().sort((a, b) => a.base - b.base)) {
          let best = -Infinity;
          for (const site of table[player]) {
            let nearest = desired,
              same = 0;
            for (const other of result)
              if (other.player !== player) {
                nearest = Math.min(nearest, distance(site.i, other.i));
                if (site.style === other.style) same++;
              }
            if (nearest < guard) continue;
            const value = site.score - 0.076 * (desired - nearest) - 0.041 * Math.min(2, same);
            if (value > best) {
              best = value;
              result[player] = site;
            }
          }
        }
      return result;
    }
  }
  return null;
}
