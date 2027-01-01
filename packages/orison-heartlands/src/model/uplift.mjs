import { clamp, grid, regions } from "./geology.mjs";
export function relief(setup, crust, strength) {
  const { n, tiles, noise } = grid(setup);
  const { rock, compression, arc, shield, rift } = crust,
    land = Uint8Array.from(rock, (x) => x > 0),
    z = new Float32Array(n);
  // Sedimentation and sea incursions: do not confuse every wet speck with a lake.
  const seas = regions(
    land.map((x) => 1 - x),
    tiles
  );
  for (const sea of seas.slice(1)) if (sea.length < 5) for (const i of sea) land[i] = 1;
  for (const { i, u, v } of tiles) {
    if (!land[i]) continue;
    const low = clamp(rock[i] / 4);
    const folds = Math.abs(noise(u, v, 2.2, 90)) + 0.25 * noise(u, v, 1, 95);
    const rolling =
      31 * noise(u, v, 5.7, 61) + 18 * noise(u, v, 2.1, 62) + 16 * noise(u, v, 1.2, 63);
    const ancient = low * (32 + 38 * shield[i] + 34 * noise(u, v, 10, 71));
    z[i] = Math.max(
      4,
      19 +
        ancient +
        rolling +
        strength * Math.pow(compression[i], 1.32) * (164 + 79 * folds) +
        18 * arc[i] -
        rift[i] * 20
    );
  }
  // Thermal erosion: material above repose moves downslope. Loss at the coast
  // is not redeposited on the land surface.
  for (let pass = 0; pass < 2; pass++) {
    const dz = new Float32Array(n);
    for (const { i, neighbors } of tiles)
      if (land[i])
        for (const j of neighbors) {
          const slump = Math.max(0, z[i] - z[j] - 139) * 0.074;
          dz[i] -= slump;
          if (land[j]) dz[j] += slump * 0.81;
        }
    for (let i = 0; i < n; i++) z[i] += dz[i];
  }
  return { land, z };
}
