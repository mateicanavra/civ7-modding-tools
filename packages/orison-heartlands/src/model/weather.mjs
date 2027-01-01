import { clamp, sq } from "./geology.mjs";

const bump = (x, w) => Math.exp(-sq(x / w));

// Vapour crosses the upwind hex faces in four seasonal states. Sea temperature
// controls vapour supply; equatorial rain follows the sun.
export function weather(g, land, z, marine, vapor) {
  const { tiles, n, at, noise } = g;
  const rain = new Float32Array(n),
    peak = new Float32Array(n),
    driest = new Float32Array(n).fill(1);
  const fetch = new Float32Array(n),
    warmth = new Float32Array(n);
  for (const { i, x, y, u, v, lat } of tiles) {
    warmth[i] =
      noise(u, v, 9, 117) * 4 + noise(u, v, 3, 125) * 1.65 - Math.sign(lat) * marine[i] * 1.55;
    if (!land[i]) {
      fetch[i] = clamp(
        (0.93 - 0.47 * sq(Math.abs(lat) / 75) + 0.051 * marine[i] + 0.04 * noise(u, v, 6, 61)) *
          (1 + (vapor - 1) * bump(lat, 23)),
        0.31,
        1.1 * Math.max(1, vapor)
      );
    }
  }
  const wet = new Float32Array(n);
  for (const season of [-1, -0.34, 0.34, 1]) {
    const wind = tiles.map(({ i, x, y, u, v, lat }) => {
      const a = lat - season * 9 + warmth[i],
        abs = Math.abs(a);
      const west = abs > 31 && abs < 63;
      const dx = west ? -1 : 1,
        sy = (west ? -1 : 1) * Math.sign(a || 1);
      const off = (y & 1) + (dx < 0 ? -1 : 0);
      const lifts =
        0.104 + 0.125 * bump(abs, 13) - 0.082 * bump(abs - 26, 7.5) + 0.026 * bump(abs - 48, 10);
      const sink = 0.13 * bump(abs - 27, 8) + 0.017;
      const neighbors = [
        [at(x + dx, y), 0.53],
        [at(x + off, y + sy), 0.31],
        [at(x + off, y - sy), 0.1],
        [at(x + off - dx, y + sy), 0.06],
      ].filter(([j]) => j >= 0);
      return {
        neighbors: neighbors.map(([j, w]) => [
          j,
          w,
          clamp(lifts + Math.max(0, z[i] - z[j]) * 0.00165, 0.019, 0.76),
        ]),
        sink,
      };
    });
    let air = fetch.slice(),
      next = new Float32Array(n);
    for (let tick = 0; tick < 19; tick++) {
      for (let i = 0; i < n; i++) {
        if (!land[i]) {
          next[i] = fetch[i];
          continue;
        }
        let caught = 0,
          incoming = 0;
        for (const [j, w, drop] of wind[i].neighbors) {
          const q = air[j] * w;
          incoming += q;
          caught += q * drop;
        }
        const shadow = Math.max(0, 0.027 - 0.000033 * z[i]);
        next[i] = clamp((incoming - caught) * (1 - wind[i].sink) + 0.32 * caught + shadow);
        if (tick === 18) {
          rain[i] += caught * 0.25;
          peak[i] = Math.max(peak[i], caught);
          driest[i] = Math.min(driest[i], caught);
        }
      }
      [air, next] = [next, air];
    }
  }
  for (const { i, u, v } of tiles)
    if (land[i]) {
      const monsoon = peak[i] - rain[i];
      const sustained = (rain[i] + 0.27 * monsoon) * Math.exp(-Math.max(0, z[i] - 160) / 450);
      wet[i] = clamp(13 + 1000 * sustained + 5 * noise(u, v, 5, 122), 10, 250);
    }
  return { wet, warmth, driest };
}
