import { clamp, grid, regions, sq } from "./geology.mjs";

// Terrain 0 ocean, 1 shelf, 2 alluvium, 3 broken upland, 4 summit, 5 volcanic summit.
// Biome 0 marine, 1 temperate grassland, 2 plains, 3 tropical, 4 desert, 5 tundra.
export function landscape(
  setup,
  { arc, compression, rock, shield, rift },
  { land, wet, flow, z, warmth, sediment, scour, anomaly }
) {
  const { n, tiles, noise } = grid(setup);
  const terrain = new Uint8Array(n),
    biome = new Uint8Array(n),
    region = new Uint8Array(n);
  const height = new Uint16Array(n),
    rain = new Uint8Array(n);
  const moisture = new Float32Array(n),
    cold = new Float32Array(n),
    rugged = new Float32Array(n);
  for (const { i, lat, u, v, neighbors } of tiles) {
    if (!land[i]) {
      terrain[i] = neighbors.some((j) => land[j]) ? 1 : 0;
      continue;
    }
    const mean = neighbors.reduce((t, j) => t + Math.abs(z[j] - z[i]), 0) / neighbors.length;
    const confluence = clamp(Math.log1p(flow[i]) - 0.82, 0, 2.7);
    const deviation = noise(u, v, 3, 183);
    const gap = noise(u, v, 1.9, 191) + 0.48 * noise(u, v, 3.4, 192);
    rugged[i] =
      0.62 * z[i] + 0.56 * mean + 48 * compression[i] - 55 * confluence + 20 * deviation + 30 * gap;
    height[i] = Math.round(45 + 0.88 * z[i]);
    terrain[i] = rugged[i] > 322 && flow[i] < 2.7 ? 4 : rugged[i] > 182 || mean > 137 ? 3 : 2;
    // Continentality and altitude alter temperature. Moist valley floors can
    // interrupt a rain shadow, but a river does not make a whole desert green.
    const latitude = Math.max(0, Math.abs(lat + warmth[i] * 1.3) - anomaly[i] * 0.7);
    cold[i] = latitude + 0.023 * z[i] + deviation * 2.8 + clamp(rock[i] - 2, 0, 5) * 0.55;
    const basinHeat = 7 * Math.exp(-sq((latitude - 26) / 9));
    const demand = clamp(1.13 - latitude * 0.008, 0.55, 1.11);
    moisture[i] = (wet[i] + 19 * confluence - basinHeat) / demand;
    rain[i] = Math.round(clamp(wet[i] * 1.02 + 11 + confluence * 9, 10, 250));
  }
  const isPeak = (j) => terrain[j] >= 4;
  // A low saddle or concentrated outflow can open a route across a ridge.
  function ridgeGap(i, adj) {
    const summits = adj
      .filter(isPeak)
      .map((j) => z[j])
      .sort((a, b) => b - a);
    return (z[i] + 22 < summits[1] || flow[i] > 1.95) && arc[i] < 1.05;
  }
  const candidates = tiles.filter((t) => isPeak(t.i)).sort((a, b) => rugged[b.i] - rugged[a.i]);
  for (const { i, u, v, neighbors } of candidates) {
    const adjacent = neighbors.filter(isPeak).length;
    if (
      neighbors.filter((j) => land[j]).length < 3 ||
      adjacent >= 4 ||
      (adjacent >= 2 && ridgeGap(i, neighbors))
    ) {
      terrain[i] = 3;
      continue;
    }
    if (arc[i] > 0.69 && noise(u, v, 1.8, 102) > 0.28 && !neighbors.some((j) => terrain[j] === 5))
      terrain[i] = 5;
  }
  // One regional averaging step, retaining local relief and wet corridors.
  for (const { i, u, v, neighbors } of tiles)
    if (land[i]) {
      const inland = neighbors.filter((j) => land[j]);
      const mid = inland.length
        ? inland.reduce((s, j) => s + moisture[j], 0) / inland.length
        : moisture[i];
      const humid =
        0.57 * moisture[i] +
        0.43 * mid +
        13 * noise(u, v, 8, 170) +
        10 * noise(u, v, 3, 171) +
        5 * noise(u, v, 1, 172);
      const temp = cold[i];
      biome[i] =
        temp > 54
          ? 5
          : humid < 40 && temp < 49
            ? 4
            : temp < 25 && humid > 88
              ? 3
              : humid < 85
                ? 2
                : 1;
    }
  // Use real connected components, not geographic quadrants, for starting areas.
  const eligible = regions(
    terrain.map((t) => t !== 0),
    tiles
  )
    .map((c) => ({ c, area: c.filter((i) => land[i]).length }))
    .sort((a, b) => b.area - a.area);
  const total = land.reduce((t, x) => t + x, 0);
  for (const [j, { c, area }] of eligible.entries())
    if (area >= total * 0.14) for (const i of c) region[i] = j + 1;
  const magmatic = new Uint8Array(n),
    metamorphic = new Uint8Array(n),
    sediments = new Uint8Array(n),
    basin = new Uint8Array(n);
  // A province records formation potential, not an unconditional deposit.
  // Keep the high-grade rock signal on adjacent foothills, not only summits.
  for (const { i, u, v, neighbors } of tiles)
    if (land[i]) {
      const volcanic = Math.max(arc[i], ...neighbors.map((j) => arc[j] * 0.76));
      const folded = Math.max(compression[i], ...neighbors.map((j) => compression[j] * 0.71));
      const exposed = clamp((scour[i] + 0.12 * z[i]) / 48);
      const alluvial = clamp(Math.log1p(sediment[i] + flow[i] * 0.8) / 3.7);
      const texture = noise(u, v, 2.5, 811);
      magmatic[i] = Math.round(
        255 * clamp(0.66 * volcanic + 0.25 * folded + 0.16 * rift[i] + 0.08 * texture)
      );
      metamorphic[i] = Math.round(
        255 *
          clamp(0.52 * folded + 0.34 * shield[i] + 0.18 * exposed - 0.2 * alluvial - 0.06 * texture)
      );
      sediments[i] = Math.round(
        255 *
          clamp(0.75 * alluvial + 0.19 * clamp(1 - z[i] / 190) + 0.12 * rift[i] + 0.07 * texture)
      );
      basin[i] = Math.round(
        255 *
          clamp(
            0.3 * rift[i] +
              0.32 * clamp(1 - z[i] / 190) +
              0.45 * clamp(1.2 - wet[i] / 86) +
              0.08 * alluvial
          )
      );
    }
  return { terrain, biome, region, height, rain, magmatic, metamorphic, sediments, basin };
}
