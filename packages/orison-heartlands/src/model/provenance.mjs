import { hexDistanceOddQPeriodicX } from "@civ7/mapgen-core/lib/grid";
import { clamp, grid } from "./geology.mjs";

// Map-scale mineral systems. A district extends along related bedrock,
// coast or habitat; there is no grid of administrative regions.
export const provinces = /** @type {const} */ ([
  "cordillera",
  "craton",
  "marbles",
  "playa",
  "silt",
  "range",
  "grove",
  "banks",
  "lagoon",
]);
const byte = (x) => Math.round(255 * clamp(x));

export function provenance(setup, crust, h, c, r, life) {
  const g = grid(setup),
    { tiles, n } = g;
  const { land, z, sediment, channelBelt, bars } = h;
  const { shield, arc, rift, compression } = crust;
  const floats = () => new Float32Array(n);
  const raw = Object.fromEntries(provinces.map((k) => [k, floats()]));
  const detritus = floats(),
    placer = floats(),
    exposure = floats();
  const order = tiles.filter((t) => land[t.i]).sort((a, b) => z[b.i] - z[a.i]);
  // Source, transport, sorting. Steep channels entrain more gravel.
  // A break in slope, an old bar or a sheltered reach arrests a fraction.
  for (const { i, neighbors } of order) {
    const j = r.receiver[i],
      slope = clamp((z[i] - z[j]) / 47);
    const suture = Math.max(...neighbors.map((q) => Math.abs(shield[i] - shield[q])));
    const mature = shield[i],
      margin = clamp(0.6 * compression[i] + 0.7 * arc[i] + 0.55 * suture);
    const exposed = clamp(0.55 * slope + 0.4 * clamp(z[i] / 340) + 0.5 * clamp(h.scour[i] / 28));
    exposure[i] = exposed;
    raw.cordillera[i] = clamp(
      0.46 * margin + (0.26 * c.magmatic[i]) / 255 + 0.16 * exposed + 0.12 * suture
    );
    raw.craton[i] = clamp(
      0.43 * mature + (0.37 * c.metamorphic[i]) / 255 + 0.24 * exposed - 0.12 * rift[i]
    );
    raw.marbles[i] = clamp(
      0.42 * margin +
        (0.19 * c.metamorphic[i]) / 255 +
        (0.25 * c.sediments[i]) / 255 +
        0.17 * clamp(1 - Math.abs(mature - 0.5) * 2)
    );
    raw.playa[i] = clamp(
      (0.6 * c.basin[i]) / 255 + 0.25 * rift[i] + 0.22 * clamp(1 - h.wet[i] / 83)
    );
    const mobile = detritus[i] + Math.pow(raw.cordillera[i], 2) * (0.14 + 0.86 * exposed);
    const settle = clamp(
      0.06 + 0.36 * (1 - slope) + 0.2 * clamp(bars[i]) + 0.14 * channelBelt[i],
      0.06,
      0.73
    );
    const trapped = mobile * settle;
    if (land[j]) detritus[j] += mobile - trapped;
    placer[i] = 1 - Math.exp(-trapped * 2.6);
    raw.silt[i] = clamp(
      (0.41 * c.sediments[i]) / 255 +
        0.22 * life.waterTable[i] +
        0.17 * clamp(sediment[i] / 9) +
        0.2 * clamp(0.6 * bars[i] + channelBelt[i] + Math.log1p(r.dryFlow[i]) / 4)
    );
    raw.range[i] = clamp(
      (0.55 * life.pasture[i]) / 255 +
        0.25 * clamp(1 - life.woodland[i] / 185) +
        0.2 * clamp(1 - slope)
    );
    raw.grove[i] = clamp(
      (0.54 * life.woodland[i]) / 255 + (0.24 * life.garden[i]) / 255 + 0.22 * life.waterTable[i]
    );
  }
  for (const { i, neighbors, lat } of tiles)
    if (!land[i]) {
      const fresh = clamp(Math.log1p(h.flow[i] + sediment[i]) / 4);
      const shelf = neighbors.filter((j) => c.terrain[j] === 1).length;
      raw.banks[i] = clamp((0.6 * life.upwelling[i]) / 255 + 0.23 * fresh + (0.17 * shelf) / 6);
      raw.lagoon[i] = clamp(
        (0.5 * life.reef[i]) / 255 +
          0.26 * clamp(1 - Math.abs(lat) / 54) +
          (0.24 * shelf) / 6 -
          0.25 * fresh
      );
    }
  const result = { placer: new Uint8Array(n), exposure: Uint8Array.from(exposure, byte) };
  for (const { i, neighbors } of order)
    result.placer[i] = byte(Math.max(placer[i], ...neighbors.map((j) => placer[j] * 0.78)));
  for (const name of provinces) {
    const marine = name === "lagoon" || name === "banks";
    const geological = ["cordillera", "craton", "marbles", "playa"].includes(name);
    const local = raw[name];
    // Rank persistent formations over isolated high tiles. Extend the
    // strongest nuclei through compatible host rock or connected habitat.
    let field = local.slice();
    for (let t = 0; t < 4; t++) {
      const next = field.slice();
      for (const { i, neighbors } of tiles) {
        if (Boolean(land[i]) === marine) continue;
        let total = field[i],
          weight = 1;
        for (const j of neighbors)
          if (land[j] === land[i]) {
            const w = geological ? 1 / (1 + 4 * Math.abs(shield[i] - shield[j])) : 1;
            total += field[j] * w;
            weight += w;
          }
        next[i] = 0.16 * local[i] + (0.84 * total) / weight;
      }
      field = next;
    }
    const ranked = tiles
      .filter((t) => Boolean(land[t.i]) !== marine && (!marine || c.terrain[t.i] === 1))
      .sort((a, b) => field[b.i] - field[a.i] || a.i - b.i);
    let signal = floats();
    const centers = [];
    for (const { i } of ranked) {
      if (centers.length >= Math.max(3, Math.round(ranked.length / (marine ? 48 : 185)))) break;
      if (centers.some((j) => hex(g, i, j) < (marine ? 7 : 10))) continue;
      centers.push(i);
      signal[i] = 0.68 + 0.32 * clamp(field[i] / Math.max(0.01, field[ranked[0].i]));
    }
    for (let tick = 0; tick < 7; tick++) {
      const next = signal.slice();
      for (const { i, neighbors } of tiles) {
        if (!signal[i]) continue;
        for (const j of neighbors) {
          if (land[i] !== land[j]) continue;
          const friction = geological
            ? 0.24 * Math.abs(shield[i] - shield[j])
            : marine
              ? c.terrain[j] === 0
                ? 0.23
                : 0
              : c.terrain[j] >= 4
                ? 0.19
                : 0;
          const cost = 0.092 + 0.087 * (1 - local[j]) + friction;
          next[j] = Math.max(next[j], signal[i] - cost);
        }
      }
      signal = next;
    }
    result[name] = Uint8Array.from(signal, (v, i) => byte(0.67 * v + 0.33 * field[i]));
  }
  return {
    placer: result.placer,
    exposure: result.exposure,
    cordillera: result.cordillera,
    craton: result.craton,
    marbles: result.marbles,
    playa: result.playa,
    silt: result.silt,
    range: result.range,
    grove: result.grove,
    banks: result.banks,
    lagoon: result.lagoon,
  };
}

export const hex = (g, i, j) => hexDistanceOddQPeriodicX(i, j, g.w);
