import type { DrawingContext, Point } from "./types.js";
export const paint = {
  ink: "#163e3e",
  ivory: "#fff9e8",
  red: "#9f4026",
  blue: "#195e79",
  coast: "#a2d8cf",
  sea: "#427f99",
  tundra: "#a7bbb1",
  desert: "#e6bc7a",
  grassland: "#b1c87e",
  plains: "#cebf78",
  tropical: "#82b16a",
} as const;
export const random = (index: number, tag = 0) => {
  let n = Math.imul(index + 137, 17427531) ^ Math.imul(tag + 53, 619871);
  n = Math.imul(n ^ (n >>> 13), 0x85ebca6b);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
};
export function mix(a: string, b: string, f: number) {
  const x = parseInt(a.slice(1), 16),
    y = parseInt(b.slice(1), 16);
  return (
    "#" +
    [16, 8, 0]
      .map((p) =>
        Math.round(((x >> p) & 255) * (1 - f) + ((y >> p) & 255) * f)
          .toString(16)
          .padStart(2, "0")
      )
      .join("")
  );
}
export function shape(
  c: DrawingContext,
  points: Point[],
  fill: string | null,
  stroke?: string,
  width = 1
) {
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
export function line(
  c: DrawingContext,
  x: number,
  y: number,
  a: number,
  b: number,
  tint: string,
  width: number
) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.lineWidth = width;
  c.strokeStyle = tint;
  c.stroke();
}
export function spot(c: DrawingContext, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}
export function star(c: DrawingContext, x: number, y: number, r: number, tint: string) {
  shape(
    c,
    Array.from({ length: 10 }, (_, k) => [
      x + r * (k % 2 ? 0.425 : 1) * Math.sin((k * Math.PI) / 5),
      y - r * (k % 2 ? 0.425 : 1) * Math.cos((k * Math.PI) / 5),
    ]),
    tint
  );
}
export function capital(c: DrawingContext, x: number, y: number, r: number) {
  spot(c, x, y, r + 2, paint.ivory);
  spot(c, x, y, r, paint.red);
  star(c, x, y, r * 0.79, paint.ivory);
}
