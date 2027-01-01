import { line, paint, random, shape, spot, star } from "./ink.js";
import type { Cell, DrawingContext, Point } from "./types.js";

// Glyphs use a one-unit tile width. Keep the same silhouette at both book scales.
function mountain(
  c: DrawingContext,
  x: number,
  y: number,
  r: number,
  volcano: boolean,
  hill: boolean
) {
  const p = (...a: Point[]): Point[] => a.map(([u, v]) => [x + r * u, y + r * v]);
  const left = hill ? "#dcc082" : "#c0ad8f",
    dark = hill ? "#9f7e4b" : "#676357";
  shape(c, p([-0.51, 0.26], [0.02, -0.45], [0.49, 0.25], [0.13, 0.32]), dark);
  shape(c, p([-0.51, 0.26], [0.02, -0.45], [-0.055, -0.12], [0.075, 0.015], [-0.12, 0.18]), left);
  shape(c, p([-0.51, 0.26], [-0.21, -0.11], [-0.26, 0.09]), hill ? "#f2dd9d" : "#ecdbb6");
  shape(
    c,
    p([0.49, 0.25], [0.02, -0.45], [0.25, 0.14], [0.14, 0.04], [0.12, 0.32]),
    hill ? "#b29052" : "#837768"
  );
  if (!hill)
    shape(
      c,
      p(
        [-0.23, -0.115],
        [0.02, -0.45],
        [0.245, -0.12],
        [0.098, -0.205],
        [0.025, -0.1],
        [-0.048, -0.205]
      ),
      volcano ? "#d55d2e" : "#fff9e9"
    );
  if (volcano) shape(c, p([-0.112, -0.281], [0.02, -0.47], [0.129, -0.282]), "#763323");
}
function tree(c: DrawingContext, x: number, y: number, r: number, a: string, b: string) {
  shape(
    c,
    [
      [x - r, y + r * 0.9],
      [x, y - r * 1.6],
      [x + r, y + r * 0.9],
    ],
    a
  );
  shape(
    c,
    [
      [x - r, y + r * 0.9],
      [x, y - r * 1.6],
      [x, y + r * 0.9],
    ],
    b
  );
}
function leaf(c: DrawingContext, x: number, y: number, r: number, a: string, b: string) {
  shape(
    c,
    [
      [x - r, y],
      [x - r * 0.5, y - r * 0.96],
      [x + r * 0.5, y - r * 0.96],
      [x + r, y],
      [x + r * 0.48, y + r * 0.76],
      [x - r * 0.52, y + r * 0.76],
    ],
    a
  );
  shape(
    c,
    [
      [x - r, y],
      [x - r * 0.5, y - r * 0.96],
      [x + r * 0.5, y - r * 0.96],
      [x, y],
      [x - r * 0.52, y + r * 0.76],
    ],
    b
  );
}
export function landmark(c: DrawingContext, p: Cell, i: number) {
  const f = p.feature || "",
    hill = p.ground === "hill";
  if (p.peak || p.volcano) {
    mountain(c, -0.21, 0.01, 0.58, false, true);
    mountain(c, 0.025, -0.02, 0.96, !!p.volcano, false);
    mountain(c, 0.264, 0.15, 0.45, false, true);
  } else if (hill) {
    mountain(c, -0.108, 0.008, 0.62, false, true);
    mountain(c, 0.17, 0.076, 0.51, false, true);
  } else if (/forest|woodland|taiga|mangrove/.test(f)) {
    const jungle = /rainforest|mangrove/.test(f),
      open = /woodland/.test(f),
      taiga = f === "taiga";
    const a = jungle ? "#145842" : open ? "#6e7435" : taiga ? "#385d54" : "#355d37";
    const b = jungle ? "#389155" : open ? "#a5a54a" : taiga ? "#77947b" : "#729647";
    for (let j = 0; j < (jungle ? 10 : open ? 4 : 7); j++) {
      const x = ((j % 3) - 1) * 0.215 + 0.09 * (random(i, 12 + j) - 0.5) + (j === 9 ? 0.2 : 0);
      const y = -0.225 + Math.floor(j / 3) * 0.21 + random(i, 41 + j) * 0.08;
      if (open) {
        line(c, x, y, x, y + 0.13, "#785834", 0.027);
        leaf(c, x, y, 0.103, a, b);
      } else if (jungle) leaf(c, x, y, 0.145 + random(i, j) * 0.031, a, b);
      else tree(c, x, y, 0.115, a, b);
    }
  } else if (/reef|atoll/.test(f)) {
    const tint = f === "cold_reef" ? "#e1e6cd" : "#fff3be";
    for (let q = 0; q < 9; q++) {
      const theta = q * 0.56 + random(i);
      const x = Math.cos(theta) * 0.26,
        y = Math.sin(theta) * 0.174;
      spot(c, x, y, 0.084, "#64c5b2");
      spot(c, x, y, 0.042, tint);
    }
  } else if (/marsh|bog|lotus|spring|oasis|watering_hole/.test(f)) {
    leaf(c, 0, 0.05, 0.258, "#649d73", "#80ab61");
    leaf(c, 0, 0.05, 0.173, "#379ca1", "#92d7c9");
    for (let k = -1; k <= 1; k++)
      line(c, -0.108, 0.08, -0.114 + k * 0.08, -0.185 + random(i, k) * 0.09, "#4d723e", 0.029);
  } else if (f.includes("steppe") || f.includes("floodplain")) {
    for (let j = 0; j < 4; j++) {
      const x = ((j % 2) - 0.5) * 0.29,
        y = (Math.floor(j / 2) - 0.5) * 0.28;
      for (let k = -1; k <= 1; k++)
        line(
          c,
          x,
          y + 0.05,
          x + 0.058 * k,
          y - 0.05 + Math.abs(k) * 0.04,
          f.includes("steppe") ? "#a68950" : "#719349",
          0.021
        );
    }
  }
  if (p.wonder) {
    spot(c, 0.214, -0.21, 0.157, paint.ivory);
    spot(c, 0.214, -0.21, 0.133, "#995822");
    star(c, 0.214, -0.21, 0.115, "#ffea97");
  }
}
