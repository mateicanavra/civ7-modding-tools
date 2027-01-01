import { clamp, grid, regions } from "./geology.mjs";
export const features = [
  "",
  "FOREST",
  "SAVANNA_WOODLAND",
  "RAINFOREST",
  "SAGEBRUSH_STEPPE",
  "TAIGA",
  "MARSH",
  "WATERING_HOLE",
  "MANGROVE",
  "OASIS",
  "TUNDRA_BOG",
  "REEF",
  "COLD_REEF",
  "ATOLL",
  "LOTUS",
];
const byte = (x) => Math.round(255 * clamp(x));

export function succession(setup, c, h, r, growth, recovery) {
  const { tiles, n, noise } = grid(setup);
  const { biome, terrain } = c;
  const { land, wet, driest, z, sediment, scour, anomaly } = h;
  const f = () => new Float32Array(n),
    b = () => new Uint8Array(n);
  const potential = f(),
    waterTable = f(),
    fire = f(),
    cover = b(),
    lake = b();
  const woodland = b(),
    pasture = b(),
    garden = b(),
    reef = b(),
    upwelling = b();
  let density = f();
  for (const part of regions(
    land.map((v) => 1 - v),
    tiles
  ).slice(1))
    if (part.length < 13) for (const i of part) lake[i] = 1;

  for (const { i, neighbors, lat, u, v } of tiles) {
    const salt = neighbors.filter((j) => !land[j] && !lake[j]);
    const inland = neighbors.filter((j) => land[j]);
    const texture = noise(u, v, 2.7, 3001),
      subsoil = noise(u, v, 1.1, 3105);
    const seaTemp = 29 - 0.0059 * lat * lat + anomaly[i];
    if (!land[i]) {
      const plume = clamp(Math.log1p(h.flow[i] + sediment[i]) / 3);
      const arc = Math.max(...neighbors.map((j) => c.magmatic[j] / 255));
      const clarity = clamp(0.56 + 0.32 * texture + 0.22 * subsoil - 0.61 * plume);
      reef[i] = byte(0.58 * clarity + 0.25 * clamp((seaTemp - 12) / 15) + 0.17 * arc);
      upwelling[i] = byte(
        0.37 * plume +
          0.29 * clamp(0.46 - anomaly[i] / 6) +
          0.21 * clamp(1 - Math.abs(lat) / 74) +
          0.23 * clamp(0.5 + subsoil)
      );
      if (lake[i]) {
        if (terrain[i] === 1 && seaTemp > 7 && plume > 0.29 && subsoil > 0.16) cover[i] = 14;
      } else if (terrain[i] === 1 && clarity > (Math.abs(lat) < 55 ? 0.439 : 0.5))
        cover[i] = Math.abs(lat) < 55 ? 11 : 12;
      else if (
        !terrain[i] &&
        Math.abs(lat) < 55 &&
        neighbors.some((j) => terrain[j] === 1) &&
        clarity + 0.31 * arc > 0.63
      )
        cover[i] = 13;
      continue;
    }
    const b0 = biome[i];
    const slope = clamp((z[i] - Math.min(z[i], ...inland.map((j) => z[j]))) / 95);
    const substrate = clamp(Math.log1p(sediment[i]) / 3);
    const flood = clamp(Math.log1p(r.dryFlow[i]) / 2.5);
    const localSupply = clamp(driest[i] * 16);
    const summer = clamp((wet[i] - 19) / 120);
    const shelter = clamp(1 - slope);
    const depression = clamp(
      (inland.reduce((sum, j) => sum + z[j] - z[i], 0) / Math.max(1, inland.length) + 5) / 84
    );
    const drainage =
      0.18 * substrate + 0.17 * depression + 0.29 * flood + 0.17 * shelter + 0.19 * localSupply;
    waterTable[i] = clamp(drainage + 0.17 * clamp(1 - z[i] / 62) + 0.06 * subsoil);
    const fireCycle = clamp(
      (summer + 0.18) * (1 - localSupply) * (0.83 + 0.37 * texture) - 0.16 * substrate
    );
    fire[i] = fireCycle;
    const cold = clamp((Math.abs(lat) + 0.019 * z[i] - 51) / 19);
    potential[i] = clamp(
      0.35 * summer +
        0.23 * localSupply +
        0.43 * waterTable[i] +
        0.13 * texture +
        0.06 * subsoil +
        0.09 -
        0.24 * fireCycle -
        0.21 * cold
    );
    density[i] = potential[i];
    garden[i] = byte(
      0.37 * substrate + 0.27 * waterTable[i] + 0.19 * summer + 0.17 * shelter - 0.26 * cold
    );
    if (terrain[i] !== 2 || r.channel[i] === 2) continue;
    const stream = neighbors.some((j) => r.channel[j]) || r.channel[i];
    // Saturation and sheltered estuaries pre-empt trees. Do not confuse
    // every dry valley with a spring: recharge has to reach a local low.
    if (
      b0 === 3 &&
      salt.length &&
      salt.length <= 4 &&
      waterTable[i] + 0.11 * texture > 0.568 &&
      z[i] < 72
    )
      cover[i] = 8;
    if (b0 === 1 && stream && waterTable[i] > 0.615) cover[i] = 6;
    if (b0 === 5 && stream && waterTable[i] + 0.12 * clamp(scour[i] / 38) > 0.611) cover[i] = 10;
    if (
      (b0 === 2 || b0 === 4) &&
      !stream &&
      salt.length === 0 &&
      waterTable[i] + 0.09 * subsoil > (b0 === 4 ? 0.333 : 0.426)
    )
      cover[i] = b0 === 4 ? 9 : 7;
  }
  // Keep the most recharged spring when two touch. Resolve ties without scan bias.
  const springs = cover.slice();
  for (const { i, neighbors } of tiles)
    if (
      [7, 9].includes(springs[i]) &&
      neighbors.some(
        (j) =>
          [7, 9].includes(springs[j]) &&
          (waterTable[j] > waterTable[i] || (waterTable[j] === waterTable[i] && j < i))
      )
    )
      cover[i] = 0;
  for (let k = 0; k < 5; k++) {
    const next = density.slice();
    for (const { i, neighbors } of tiles) {
      if (!land[i] || cover[i] || terrain[i] >= 4) continue;
      const adjacent = neighbors.filter((j) => land[j] && terrain[j] < 4 && !cover[j]);
      const propagules =
        adjacent.reduce((s, j) => s + density[j] * density[j], 0) / Math.max(1, adjacent.length);
      const carry = clamp(
        potential[i] + 0.42 * propagules * recovery * (1 - fire[i]) - 0.1 * fire[i]
      );
      next[i] = clamp(density[i] + 0.53 * (carry - density[i]));
    }
    density = next;
  }
  for (const { i } of tiles)
    if (land[i]) {
      const b0 = biome[i];
      woodland[i] = byte(density[i]);
      pasture[i] = byte(
        0.62 * (1 - Math.abs(density[i] - 0.36) * 1.56) + 0.28 * waterTable[i] + 0.1 * fire[i]
      );
      if (terrain[i] !== 2 || cover[i] || r.channel[i] === 2) continue;
      if (b0 === 3) {
        if (growth.forest[i] || (growth.vigor[i] > 0.48 && density[i] > 0.68)) cover[i] = 3;
      } else if (density[i] > [0, 0.65, 0.449, 0, 0.36, 0.58][b0]) cover[i] = b0;
    }
  return { cover, woodland, pasture, garden, reef, upwelling, waterTable };
}
