import type { FieldPair } from "../browserRunner/previewImpact";

const gained = "#ffae36";
const lost = "#16e4d3";
const replaced = "#cc386a";
const absent = "#797787";

function missing(value: number, field: FieldPair) {
  const noData = field.scale?.noData;
  return !Number.isFinite(value) || (noData?.kind === "sentinel" && value === noData.value);
}

function caption(value: number, field: FieldPair) {
  if (missing(value, field)) return "Unavailable";
  const entry = field.meta?.categories?.find((category) => category.value === value);
  return entry?.label ?? (Object.is(value, -0) ? "-0" : String(value));
}

/** Use both raw observations even when the painted atlas rounds them to the same shade. */
export function transition(field: FieldPair, index: number) {
  const a = field.before[index];
  const b = field.after[index];
  const from = caption(a, field);
  const to = caption(b, field);
  return Object.is(a, b) ? from : `${from} → ${to}`;
}

export type ChangeOverlay = ReturnType<typeof changeOverlay>;

/** Mark changed hexes from pin to draft, regardless of which map is on screen. */
export function changeOverlay(field: FieldPair) {
  const categories = field.meta?.categories;
  const nominal =
    field.scale?.scale === "categorical" || field.meta?.palette?.kind === "categorical";
  const binary = categories?.length === 2 ? categories : undefined;
  const marks: { index: number; color: string; size: number }[] = [];
  const counts = new Map<string, number>();
  for (let index = 0; index < field.after.length; index++) {
    const a = field.before[index],
      b = field.after[index];
    if (Object.is(a, b)) continue;
    let color = replaced;
    let size = 0.34;
    if (missing(a, field) || missing(b, field)) color = absent;
    else if (binary && b === binary[1].value) color = gained;
    else if (binary && b === binary[0].value) color = lost;
    else if (!nominal && a !== b) {
      color = b > a ? gained : lost;
      if (field.maxDelta > 0)
        size = 0.16 + 0.22 * Math.sqrt(Math.min(1, Math.abs(b - a) / field.maxDelta));
    }
    marks.push({ index, color, size });
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  const legend: [string, string][] = [];
  function add(color: string, label: string) {
    const count = counts.get(color);
    if (count) legend.push([color, `${count.toLocaleString()} ${label}`]);
  }
  add(gained, binary ? `to ${binary[1].label}` : "higher");
  add(lost, binary ? `to ${binary[0].label}` : "lower");
  add(replaced, "replaced");
  add(absent, "unavailable");
  return { marks, legend };
}
