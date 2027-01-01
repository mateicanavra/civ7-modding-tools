import { landmark } from "./glyphs.js";
import { coordinate, corners, delta, distance, framing } from "./grid.js";
import { capital, line, mix, paint, random, shape, spot } from "./ink.js";
import type { Cell, DrawingContext, DrawOptions, Frame, Grid, Point } from "./types.js";

export const legend = [
  [paint.grassland, "Grassland"],
  [paint.plains, "Plains"],
  [paint.tropical, "Tropical"],
  [paint.desert, "Desert"],
  [paint.tundra, "Tundra"],
  ["#105e80", "Navigable"],
] as const;

const biomes = new Map<string, string>(Object.entries(paint));

export function terrain(t: Cell, i: number) {
  if (t.river === 2) return "#73b9bd";
  if (t.peak) return mix("#827865", "#aaa08d", random(i));
  if (t.lake) return "#72b8c5";
  if (t.ground === "ocean")
    return mix("#376f8b", "#4a899f", 0.5 + 0.24 * Math.sin(i * 0.013) + 0.1 * random(i));
  if (t.ground === "coast") return mix("#79bbb9", "#a8d9cc", 0.2 + 0.57 * random(i));
  const base = biomes.get(t.biome) || "#b0b188";
  const bg = t.ground === "hill" ? mix(base, "#ab8958", 0.26) : base;
  return random(i) > 0.5
    ? mix(bg, "#fbeb9b", 0.2 * (random(i) - 0.5))
    : mix(bg, "#205c44", 0.19 * (0.5 - random(i)));
}

// Draw into a cropped region of any Canvas2D, in logical pixels.
export function draw<T extends Cell>(
  c: DrawingContext,
  g: Grid<T>,
  {
    x = 0,
    y = 0,
    width = c.canvas.width,
    height = c.canvas.height,
    center,
    scale,
    fill = terrain,
    details = true,
    streams = true,
    gridlines = false,
    markers = false,
    focus = -1,
    focusRadius = 3,
    resources = false,
  }: DrawOptions<T> = {}
): Frame {
  const f = framing(g, width, height, { center, scale });
  const s = f.scale;
  const period = s * g.width;
  const copies = g.wrap ? Math.ceil(width / (2 * period) + 0.5) : 0;
  if (!Number.isSafeInteger(copies)) throw Error("Invalid hex viewport");
  c.save();
  try {
    c.translate(x, y);
    c.beginPath();
    c.rect(0, 0, width, height);
    c.clip();

    const visible: [number, number, number, T][] = [];
    c.lineJoin = "round";
    c.lineCap = "round";
    c.fillStyle = paint.sea;
    c.fillRect(0, 0, width, height);
    const starts = new Set(g.founders?.map((t) => t.index));
    for (let i = 0; i < g.cells.length; i++) {
      const [a, b] = f.point(i);
      if (b < -s || b > height + s) continue;
      for (let copy = -copies; copy <= copies; copy++) {
        const dx = copy * period;
        if (a + dx < -s || a + dx > width + s) continue;
        visible.push([i, a + dx, b, g.cells[i]]);
      }
    }
    for (const [i, a, b, t] of visible) {
      const color = fill(t, i, g);
      c.save();
      c.translate(a, b);
      c.scale(s, s);
      shape(c, corners, color, color, 1.04 / s);
      const peak: Point = [-0.1 + 0.08 * random(i, 1), -0.14 + 0.09 * random(i, 2)],
        water = t.biome === "marine";
      const strength = water ? 0.028 : t.ground === "hill" ? 0.155 : details ? 0.067 : 0.034;
      for (let j = 0; j < 6; j++)
        shape(
          c,
          [peak, corners[j], corners[(j + 1) % 6]],
          j < 3 ? "rgba(21,43,40," + strength + ")" : "rgba(255,255,222," + strength + ")"
        );
      if (gridlines) shape(c, corners, null, "rgba(255,250,225,.32)", 0.01);
      c.restore();
    }
    if (details)
      for (const [i, a, b, t] of visible) {
        c.save();
        c.translate(a, b);
        c.scale(s, s);
        if (t.biome === "marine" && !t.feature && random(i, 22) > 0.85) {
          line(c, -0.18, -0.045, 0.08, -0.045, "#ffffff31", 0.019);
          line(c, -0.04, 0.034, 0.186, 0.034, "#ffffff35", 0.018);
        }
        landmark(c, t, i);
        c.restore();
      }
    if (streams)
      for (const pass of [0, 1])
        for (const [i, a, b, t] of visible) {
          if (!t.river || t.to === undefined) continue;
          const [u, v] = coordinate(g, i),
            [d, e] = coordinate(g, t.to);
          const large = t.river === 2;
          line(
            c,
            a,
            b,
            a + delta(g, d - u) * s,
            b + (e - v) * s,
            pass ? (large ? "#105e80" : "#27758e") : "#fffde0b0",
            Math.max(1, s * ((large ? 0.231 : 0.066) + (pass ? 0 : 0.066)))
          );
        }
    if (focus >= 0)
      for (const [i, a, b] of visible)
        if (distance(g, i, focus) > focusRadius) {
          c.save();
          c.translate(a, b);
          c.scale(s, s);
          shape(c, corners, "#fff9e4aa");
          c.restore();
        }
    for (const [i, a, b, t] of visible) {
      if (focus >= 0 && distance(g, i, focus) > focusRadius) continue;
      if (markers && starts.has(i)) capital(c, a, b, s * 0.27);
      else if (resources && t.resource) {
        if (s < 50) {
          spot(c, a, b, s * 0.077, "#fff8de");
          spot(c, a, b, s * 0.055, "#884621");
          continue;
        }
        const label = t.resource.replace(/_/g, " ").replace(/\b\w/g, (a) => a.toUpperCase());
        c.save();
        c.font = "bold " + s * 0.178 + "px Helvetica Neue, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        const w = Math.min(s * 0.94, c.measureText(label).width + 0.118 * s);
        c.fillStyle = "#fff9e6";
        c.strokeStyle = "#8b5f36";
        c.lineWidth = 0.016 * s;
        c.beginPath();
        c.roundRect(a - w / 2, b - s * 0.148, w, s * 0.29, s * 0.045);
        c.fill();
        c.stroke();
        c.fillStyle = "#49311b";
        c.fillText(label, a, b + s * 0.007, s * 0.82);
        c.restore();
      }
    }
  } finally {
    c.restore();
  }
  return f;
}
