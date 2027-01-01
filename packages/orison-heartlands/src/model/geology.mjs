import { clamp as bound, wrapX } from "@civ7/mapgen-core";
import { forEachHexNeighborOddQWithDirection } from "@civ7/mapgen-core/lib/grid";
export const clamp = (x, a = 0, b = 1) => bound(x, a, b);

// Core enumerates by direction slot. Tie-breaking and river writes require
// W,E,NW,NE,SW,SE, including across the seam and along clipped polar rows.
const slots = [
  [0, 1, 5, 3, 4, 2],
  [0, 1, 4, 2, 5, 3],
];
export const sq = (x) => x * x;
export const wrap = (x) => x - 96 * Math.round(x / 96);
const smooth = (t) => t * t * (3 - 2 * t);

function hash(a, b, c) {
  let h = Math.imul(a, 104395301) ^ Math.imul(b, 122949829) ^ Math.imul(c, 1434869437);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}
function field(seed) {
  return function noise(x, y, size, k) {
    const period = Math.round(96 / size);
    x *= period / 96;
    y /= size;
    const i = Math.floor(x),
      j = Math.floor(y),
      u = smooth(x - i),
      v = smooth(y - j);
    const a = (i + 2 * period) % period,
      b = (a + 1) % period,
      c = seed + Math.imul(k, 5503);
    return (
      (1 - v) * ((1 - u) * hash(a, j, c) + u * hash(b, j, c)) +
      v * ((1 - u) * hash(a, j + 1, c) + u * hash(b, j + 1, c))
    );
  };
}

export function grid(setup) {
  const { width: w, height: h } = setup.dimensions,
    n = w * h;
  const at = (x, y) => (y < 0 || y >= h ? -1 : y * w + wrapX(x, w));
  const tiles = Array.from({ length: n }, (_, i) => {
    const x = i % w,
      y = (i / w) | 0;
    const ordered = [];
    forEachHexNeighborOddQWithDirection(x, y, w, h, (a, b, d) => {
      ordered[slots[y & 1][d]] = b * w + a;
    });
    const neighbors = ordered.filter((i) => i >= 0);
    const u = ((x + 0.25 + 0.5 * (y & 1)) * 96) / w,
      v = ((y + 0.5) * 60) / h;
    return {
      i,
      x,
      y,
      u,
      v,
      neighbors,
      lat:
        (v / 60 - 0.5) * (setup.latitudeBounds.topLatitude - setup.latitudeBounds.bottomLatitude) +
        (setup.latitudeBounds.topLatitude + setup.latitudeBounds.bottomLatitude) * 0.5,
    };
  });
  return { w, h, n, at, tiles, noise: field(setup.mapSeed) };
}

// Exact BFS member order affects downstream ties. Core's component summary
// uses DFS and computes a diameter we don't use in the hot loop.
export function regions(mask, tiles) {
  const unseen = Uint8Array.from(mask),
    out = [];
  for (let i = 0; i < mask.length; i++)
    if (unseen[i]) {
      const part = [i];
      unseen[i] = 0;
      for (const p of part)
        for (const j of tiles[p].neighbors)
          if (unseen[j]) {
            unseen[j] = 0;
            part.push(j);
          }
      out.push(part);
    }
  return out.sort((a, b) => b.length - a.length);
}

// A separate stream for the large-scale structure. No engine RNG calls:
// the same signed map seed can replay a world in the headless SDK.
export function stream(seed) {
  let state = seed | 0;
  return (a = 0, b = 1) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return a + (b - a) * (((t ^ (t >>> 14)) >>> 0) / 4294967296);
  };
}
