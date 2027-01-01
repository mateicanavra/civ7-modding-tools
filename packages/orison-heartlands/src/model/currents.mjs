import { clamp, wrap } from "./geology.mjs";

// Steady wind-driven gyres. Relax a stream function in each enclosed
// basin, with coasts as no-through-flow boundaries and westward bias.
// Surface heat then travels along those flows and relaxes toward latitude.
export function circulate(g, land, strength = 1) {
  const { n, tiles, at, w } = g;
  const f = () => new Float32Array(n);
  const forcing = f(),
    psi = f(),
    east = f(),
    north = f(),
    heat = f(),
    base = f(),
    anomaly = f();
  const wind = (lat) => -Math.cos((lat * Math.PI) / 39);
  for (const { i, lat } of tiles) {
    base[i] = heat[i] = 29 - 0.0059 * lat * lat;
    if (!land[i]) forcing[i] = (wind(lat + 5) - wind(lat - 5)) * 0.48;
  }
  if (!strength) return { anomaly, east, north };
  for (let step = 0; step < 70; step++) {
    for (const { i, x, y } of tiles) {
      if (land[i]) continue;
      const a = psi[at(x - 1, y)],
        b = psi[at(x + 1, y)];
      const c = psi[at(x, y - 1)] || 0,
        d = psi[at(x, y + 1)] || 0;
      psi[i] = 0.25 * (0.68 * a + 1.32 * b + c + d + forcing[i]);
    }
  }
  const flux = Array.from({ length: n }, () => []);
  for (const { i, x, y, u, v, lat, neighbors } of tiles) {
    if (land[i]) continue;
    east[i] = 0.5 * ((psi[at(x, y + 1)] || 0) - (psi[at(x, y - 1)] || 0));
    north[i] = 0.5 * (psi[at(x - 1, y)] - psi[at(x + 1, y)]);
    east[i] += 0.14 * wind(lat);
    const incoming = flux[i];
    for (const j of neighbors) {
      if (land[j]) continue;
      const dx = (wrap(u - tiles[j].u) * w) / 96,
        dy = ((v - tiles[j].v) * w) / 96;
      const weight = Math.max(0, dx * east[i] + dy * north[i]);
      incoming.push([j, 0.021 + weight]);
    }
  }
  let a = heat,
    b = f();
  for (let tick = 0; tick < 28; tick++) {
    for (const { i, neighbors } of tiles)
      if (!land[i]) {
        let q = a[i] * 0.45,
          total = 0.45;
        for (const [j, k] of flux[i]) {
          q += a[j] * k;
          total += k;
        }
        b[i] = (0.93 * q) / total + 0.07 * base[i];
      }
    [a, b] = [b, a];
  }
  for (const { i } of tiles) if (!land[i]) anomaly[i] = clamp((a[i] - base[i]) * strength, -9, 9);
  // The marine signal fades inland.
  for (let tick = 0; tick < 7; tick++) {
    const next = anomaly.slice();
    for (const { i, neighbors } of tiles)
      if (land[i]) {
        let sum = 0;
        for (const j of neighbors) sum += anomaly[j];
        next[i] = (sum / neighbors.length) * 0.91;
      }
    anomaly.set(next);
  }
  return { anomaly, east, north };
}
