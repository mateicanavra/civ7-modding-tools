import type { Camera, Frame, Geometry, Grid, Point } from "./types.js";

// Pointy, odd-row coordinates. The south-west row is row zero.
export const rise = Math.sqrt(3) / 2;
const radius = 1 / Math.sqrt(3);
export const corners = Array.from(
  { length: 6 },
  (_, k): Point => [
    radius * Math.cos(((k + 0.5) * Math.PI) / 3),
    radius * Math.sin(((k + 0.5) * Math.PI) / 3),
  ]
);

export function coordinate(grid: Geometry, i: number): Point {
  const y = Math.floor(i / grid.width);
  return [(i % grid.width) + 0.25 + 0.5 * (y & 1), (grid.height - y - 0.5) * rise];
}

export const delta = (grid: Geometry, x: number) =>
  grid.wrap ? x - grid.width * Math.round(x / grid.width) : x;

export function distance(grid: Geometry, i: number, j: number) {
  const [x, y] = coordinate(grid, i);
  const [u, v] = coordinate(grid, j);
  const h = Math.round(Math.abs(y - v) / rise);
  return Math.max(h, Math.abs(delta(grid, x - u)) + h / 2);
}

export function findCell(g: Geometry, x: number, y: number) {
  const row = g.height - 1 - Math.floor(y / rise);
  for (let r = Math.max(0, row - 1); r <= Math.min(row + 1, g.height - 1); r++) {
    const col = Math.round(x - 0.25 - 0.5 * (r & 1));
    if (!g.wrap && (col < 0 || col >= g.width)) continue;
    const i = r * g.width + (((col % g.width) + g.width) % g.width);
    const [a, b] = coordinate(g, i);
    const dx = Math.abs(delta(g, x - a));
    // Near the outer margin the nearest centre may still be outside hit range.
    // Test both vertical sides and the four sloping sides of the actual hex.
    if (dx <= 0.5 && Math.abs(y - b) <= radius * (1 - dx)) return i;
  }
  return -1;
}

export function framing(
  grid: Geometry,
  w: number,
  h: number,
  {
    center = [grid.width / 2, (grid.height * rise) / 2],
    scale = Math.min(w / grid.width, h / (grid.height * rise)),
  }: Camera = {}
): Frame {
  if (
    ![w, h, scale, grid.width * scale].every((v) => Number.isFinite(v) && v > 0) ||
    !center.every(Number.isFinite)
  )
    throw Error("Invalid hex viewport");
  const point = (i: number): Point => {
    const [x, y] = coordinate(grid, i);
    return [w / 2 + delta(grid, x - center[0]) * scale, h / 2 + (y - center[1]) * scale];
  };
  const at = (a: number, b: number) => {
    if (a < 0 || b < 0 || a >= w || b >= h) return -1;
    return findCell(grid, center[0] + (a - w / 2) / scale, center[1] + (b - h / 2) / scale);
  };
  return { point, scale, at };
}

/** Check a projected grid once when accepting a new result, before drawing its lenses. */
export function validate<G extends Grid>(g: G): G {
  if (
    !Number.isSafeInteger(g.width) ||
    !Number.isSafeInteger(g.height) ||
    g.width < 1 ||
    g.height < 1 ||
    typeof g.wrap !== "boolean" ||
    !Array.isArray(g.cells) ||
    g.cells.length !== g.width * g.height
  ) {
    throw Error("Invalid hex grid");
  }
  const inBounds = (i: number) => Number.isInteger(i) && i >= 0 && i < g.cells.length;
  for (const [i, t] of g.cells.entries()) {
    if (!t || typeof t.ground !== "string" || typeof t.biome !== "string") {
      throw Error("Invalid cell " + i);
    }
    if (t.river !== undefined && t.river !== 0 && t.river !== 1 && t.river !== 2)
      throw Error("Invalid river class at " + i);
    if (t.river && t.to !== undefined && (!inBounds(t.to) || distance(g, i, t.to) !== 1))
      throw Error("Nonadjacent river at " + i);
  }
  for (const marker of g.founders ?? []) {
    if (!inBounds(marker.index)) throw Error("Invalid marker index");
  }
  return g;
}
