import { clamp, grid } from "./geology.mjs";

// A warm biome alone cannot sustain canopy. During the driest quarter,
// deep alluvium and downslope water recharge a small root-zone reservoir.
// Local forest seeds recovery in adjacent suitable clearings.
export function growForest(setup, chart, history, recovery) {
  const { tiles, noise, n } = grid(setup);
  const { wet, flow, driest, sediment, z } = history;
  const vigor = new Float32Array(n);
  const eligible = chart.terrain.map((t, i) => t === 2 && chart.biome[i] === 3);
  let forest = new Uint8Array(n);
  for (const { i, u, v, neighbors } of tiles) {
    if (!eligible[i]) continue;
    const low = Math.min(z[i], ...neighbors.filter((j) => history.land[j]).map((j) => z[j]));
    const drain = clamp((z[i] - low) / 105);
    const storage = clamp(Math.log1p(sediment[i]) / 3.2);
    const supply = clamp(Math.log1p(flow[i]) / 2.6);
    const reserve = clamp(0.56 * storage + 0.53 * supply + 0.18 * (1 - drain));
    const water = clamp((wet[i] - 50) / 93);
    const survival = clamp(13 * driest[i] + 0.32 * reserve);
    const shelter = 0.09 * noise(u, v, 3.9, 1445) + 0.045 * noise(u, v, 1.7, 763);
    vigor[i] = 0.42 * water + 0.38 * survival + 0.2 * reserve + shelter - 0.055 * drain;
    forest[i] = Number(vigor[i] >= 0.74);
  }
  // Synchronous passes keep identical geography independent of scan direction.
  for (let pass = 0; pass < 4; pass++) {
    const next = forest.slice();
    for (const { i, neighbors } of tiles) {
      if (!eligible[i] || forest[i] || vigor[i] < 0.4) continue;
      const adjacent = neighbors.reduce((n, j) => n + forest[j], 0);
      const shade = recovery * 0.205 * (1 - Math.exp(-0.71 * adjacent));
      if (vigor[i] + shade > 0.664) next[i] = 1;
    }
    forest = next;
  }
  return { forest, vigor };
}
