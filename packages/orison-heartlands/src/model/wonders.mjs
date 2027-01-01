import { clamp } from "./geology.mjs";

function character(c, t, type) {
  const { i, neighbors } = t;
  const rock = c.metamorphic[i] / 255,
    heat = c.magmatic[i] / 255,
    moisture = c.woodland[i] / 255;
  const relief = clamp(c.height[i] / 375);
  const fault = clamp(
    (Math.max(...neighbors.map((j) => c.height[j])) -
      Math.min(...neighbors.map((j) => c.height[j]))) /
      255
  );
  const runoff = clamp(
    Math.log1p(Math.max(c.discharge[i], ...neighbors.map((j) => c.discharge[j]))) / 3.7
  );
  if (/REEF/.test(type)) return c.reef[i] / 255;
  if (/FALLS|GULLFOSS|CANYON/.test(type)) return 0.43 * runoff + 0.42 * fault + 0.15 * rock;
  if (/THERA|KILIMANJARO|FUJI|VOLCANO|VESUVIUS/.test(type)) return 0.78 * heat + 0.22 * fault;
  if (/ULURU|DESERT/.test(type))
    return (0.57 * c.basin[i]) / 255 + 0.28 * fault + 0.15 * (1 - moisture);
  if (/FOREST|FLOWERS|WOOD|JUNGLE/.test(type)) return 0.62 * moisture + 0.38 * c.waterTable[i];
  if (/TORRES|EVEREST|VINICUNCA|HOERIKWAGGO|ZHANGJIAJIE|MOUNTAIN/.test(type))
    return 0.46 * relief + 0.35 * rock + 0.19 * fault;
  return 0.46 * fault + 0.31 * Math.max(heat, moisture) + 0.23 * runoff;
}

export function chooseWonders(g, c, definitions, count, api) {
  const picks = [];
  const score = (p) => Number(p.first) * 2 + Number(p.requested);
  for (const def of definitions.slice().sort((a, b) => score(b) - score(a) || a.roll - b.roll)) {
    if (picks.length >= count) break;
    if (!def.first && !def.requested && def.chanceRoll >= def.chance) continue;
    let best,
      top = -1,
      legal = 0,
      mean = 0;
    for (const t of g.tiles) {
      if (!api.accept(t, def)) continue;
      const fit = character(c, t, def.type);
      const distance = picks.reduce((d, p) => Math.min(d, api.distance(p.t, t)), Infinity);
      const rank =
        0.68 * fit + 0.32 * clamp((distance - 4) / 14) + 0.058 * g.noise(t.u, t.v, 2.2, def.key);
      mean += fit;
      legal++;
      if (rank > top) {
        top = rank;
        best = { t, type: def.type, fit };
      }
    }
    if (best && api.stamp(best.t, def)) picks.push({ ...best, legal, mean: mean / legal });
  }
  return picks;
}
