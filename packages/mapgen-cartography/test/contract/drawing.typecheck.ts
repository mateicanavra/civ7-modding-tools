import { draw, type Grid, validate } from "../../src/index.js";

declare const browser: CanvasRenderingContext2D;
declare const offscreen: OffscreenCanvasRenderingContext2D;
const map = validate({
  width: 1,
  height: 1,
  wrap: false,
  cells: [{ ground: "flat", biome: "grassland", rain: 8 }],
});
draw(browser, map, { fill: (tile) => (tile.rain > 0 ? "#ffffff" : "#000000") });
draw(offscreen, map);

declare const projection: Grid;
// @ts-expect-error A lens must not write to the source projection.
projection.cells[0].ground = "ocean";
// @ts-expect-error An arbitrary projection does not have a rain field.
draw(browser, projection, { fill: (tile) => tile.rain });
