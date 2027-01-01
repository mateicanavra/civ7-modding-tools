import { expect, test } from "bun:test";
import { coordinate, distance, framing, rise, validate } from "../../src/index.js";

const plain = { ground: "flat", biome: "plains" };
const grid = { width: 7, height: 4, cells: Array.from({ length: 28 }, () => plain), wrap: false };

test("south-origin, odd rows east, bounded and wrapped at identical scale", () => {
  for (const wrap of [true, false]) {
    const map = validate({ ...grid, wrap });
    const frame = framing(map, 700, 600);
    const [x, y] = frame.point(2);
    expect(frame.point(9)[0] - x).toBe(50);
    expect(frame.point(9)[1] - y).toBeCloseTo(-100 * rise);
    for (let i = 0; i < 28; i++) expect(frame.at(...frame.point(i))).toBe(i);
    expect(frame.at(25, 520)).toBe(-1);
    const [left, bottom] = frame.point(0);
    expect(frame.at(left + 45, bottom + 28)).toBe(0);
    expect(frame.at(left + 45, bottom + 36)).toBe(-1);
    expect(frame.at(left, bottom + 57)).toBe(0);
    expect(frame.at(left, bottom + 58)).toBe(-1);
    expect(distance(map, 0, 6)).toBe(wrap ? 1 : 6);
    const crop = framing(map, 400, 200, { center: coordinate(map, 0), scale: 80 });
    expect(crop.at(120, 100)).toBe(wrap ? 6 : -1);
    expect(crop.at(200, 100)).toBe(0);
    expect(crop.at(-40, 100)).toBe(-1);
  }
});

test("reject invalid dimensions, markers and receivers before any lens is drawn", () => {
  const source = { ...plain, river: 1 };
  const edge = { ...grid, cells: [{ ...source, to: 6 }, ...grid.cells.slice(1)] };
  expect(() => validate(edge)).toThrow("Nonadjacent");
  const seam = { ...edge, wrap: true };
  expect(validate(seam)).toBe(seam);
  for (const to of [0, 3, -1, 28, 1.5]) {
    expect(() => validate({ ...seam, cells: [{ ...source, to }, ...grid.cells.slice(1)] })).toThrow(
      "Nonadjacent"
    );
  }
  expect(() => validate({ ...grid, founders: [{ index: 28 }] })).toThrow("marker");
  expect(() => validate({ ...grid, width: 6 })).toThrow("grid");
  expect(() => framing(grid, 700, 600, { scale: 0 })).toThrow("viewport");
});
