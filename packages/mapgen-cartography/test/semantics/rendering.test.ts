import { expect, test } from "bun:test";
import {
  type Cell,
  type DrawingContext,
  draw,
  legend,
  lensOptions,
  paint,
  projectInspection,
  readLens,
  validate,
} from "../../src/index.js";

// Record actual Canvas commands without a DOM, native canvas or platform font metrics.
function recorder() {
  const commands: unknown[][] = [];
  const ctx = new Proxy(
    { canvas: { width: 600, height: 200 } },
    {
      get(target, key) {
        if (key === "canvas") return target.canvas;
        if (key === "measureText") return () => ({ width: 24 });
        return (...args: unknown[]) => commands.push([key, ...args]);
      },
      set(_, key, value) {
        commands.push([key, value]);
        return true;
      },
    }
  ) as DrawingContext;
  return { ctx, commands };
}

const flat = { ground: "flat", biome: "tropical" };
const cells: Cell[] = [
  { ...flat, feature: "rainforest" },
  { ...flat, ground: "mountain", peak: true, volcano: true },
  { ...flat, resource: "rock_salt" },
  { ...flat, feature: "marsh" },
  { ground: "coast", biome: "marine", feature: "reef" },
  { ...flat, ground: "hill" },
];
const grid = validate({ width: 3, height: 2, wrap: false, cells, founders: [{ index: 5 }] });

test("original marks, opt-in forecasts and label scale survive a lens change", () => {
  const a = recorder(),
    b = recorder(),
    c = recorder();
  const camera = { scale: 80, x: 5, y: 4, width: 400, height: 200 };
  const surface = draw(a.ctx, grid, camera);
  const lens = draw(b.ctx, grid, { ...camera, details: false, fill: () => "#123456" });
  draw(c.ctx, grid, camera);
  expect(c.commands).toEqual(a.commands);
  expect(lens.at(...surface.point(2))).toBe(2);
  for (const ink of ["#145842", "#d55d2e", "#379ca1", "#64c5b2", "#dcc082"]) {
    expect(a.commands).toContainEqual(["fillStyle", ink]);
    expect(b.commands).not.toContainEqual(["fillStyle", ink]);
  }
  expect(b.commands).toContainEqual(["fillStyle", "#123456"]);
  expect(a.commands).not.toContainEqual(["fillStyle", paint.red]);
  expect(a.commands.some(([op]) => op === "fillText")).toBe(false);
  const large = recorder(),
    small = recorder();
  draw(large.ctx, grid, { ...camera, resources: true, markers: true });
  draw(small.ctx, grid, { scale: 20, resources: true, markers: true });
  expect(large.commands).toContainEqual(["fillStyle", paint.red]);
  expect(large.commands.some(([op, text]) => op === "fillText" && text === "Rock Salt")).toBe(true);
  expect(small.commands).toContainEqual(["fillStyle", "#884621"]);
  expect(small.commands.some(([op]) => op === "fillText")).toBe(false);
});

test("a river class alone paints no route, a known receiver crosses the short seam", () => {
  const color = legend.find(([, label]) => label === "Navigable")?.[0];
  expect(color).toBe("#105e80");
  for (const to of [undefined, 2]) {
    const map = validate({
      ...grid,
      wrap: true,
      cells: [{ ...flat, river: 2, to }, ...cells.slice(1)],
    });
    const { ctx, commands } = recorder();
    const frame = draw(ctx, map, { width: 300, height: 200, scale: 100, details: false });
    expect(commands.some(([op, v]) => op === "strokeStyle" && v === color)).toBe(to !== undefined);
    const [x, y] = frame.point(0);
    if (to !== undefined) expect(commands).toContainEqual(["lineTo", x - 100, y]);
    expect(commands.at(-1)).toEqual(["restore"]);
  }
});

test("a keyed view survives worker transfer without callbacks or inferred fields", () => {
  const modeled = {
    ...grid,
    cells: grid.cells.map((cell, i) => ({ ...cell, value: i % 2 })),
  };
  const description = {
    id: "plain",
    name: "Model",
    note: "Fitted response",
    legend: [
      ["#eeeeee", "Low"],
      ["#111111", "High"],
    ] as const,
    options: {},
    read: () => "Raw",
  };
  const result = projectInspection(modeled, "response", [
    description,
    {
      ...description,
      id: "response",
      options: { details: false, fill: (cell) => description.legend[cell.value][0] },
      read: (cell) => description.legend[cell.value][1],
    },
  ]);
  const copy = structuredClone(result);
  const lens = copy.lenses.find((candidate) => candidate.id === copy.defaultLensId)!;
  expect(lens.id).toBe("response");
  expect(lens.readings.values).toEqual(["Low", "High"]);
  expect(readLens(lens, 5)).toBe("High");
  expect(() => readLens(lens, -1)).toThrow(RangeError);
  expect(() => readLens(lens, grid.cells.length)).toThrow(RangeError);
  expect(lensOptions(copy.lenses[0]).fill).toBeUndefined();
  const { ctx, commands } = recorder();
  draw(ctx, copy.grid, lensOptions(lens));
  expect(commands).toContainEqual(["fillStyle", "#111111"]);
  expect(commands).toContainEqual(["fillStyle", "#eeeeee"]);
  expect(() => projectInspection(grid, "absent", [description])).toThrow("Missing default");
  expect(() => projectInspection(grid, "plain", [description, description])).toThrow("duplicate");
  expect(() => projectInspection(grid, "", [{ ...description, id: " " }])).toThrow("Invalid");
});
