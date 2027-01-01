import { validate } from "./grid.js";
import type { Cell, DrawOptions, Grid } from "./types.js";

type Caption = readonly [color: string, label: string];

interface LensDescription {
  readonly id: string;
  readonly name: string;
  readonly note: string;
  readonly legend: readonly Caption[];
  /** How the author describes a founder marker on a selected hex. */
  readonly markerLabel?: string;
}

type Overlays = Pick<DrawOptions, "details" | "streams" | "markers" | "resources">;

/** Authored against the actual projected cell type. Callbacks stay with the producer. */
export interface Lens<T extends Cell> extends LensDescription {
  readonly options: Overlays & Pick<DrawOptions<T>, "fill">;
  readonly read: (cell: T, index: number) => string;
}

interface TextTable {
  readonly values: readonly string[];
  readonly indices: Uint32Array;
}

/** One entry per distinct caption or paint, indexed in the same order as the grid. */
function table<T>(cells: readonly T[], project: (cell: T, index: number) => string): TextTable {
  const keys = new Map<string, number>();
  const indices = new Uint32Array(cells.length);
  cells.forEach((cell, index) => {
    const text = project(cell, index);
    const key = keys.get(text) ?? keys.size;
    if (key === keys.size) keys.set(text, key);
    indices[index] = key;
  });
  return { values: [...keys.keys()], indices };
}

/** Data sent with a completed run. No callbacks, DOM objects or recipe imports. */
export interface InspectionLens extends LensDescription {
  readonly options: Overlays;
  readonly readings: TextTable;
  readonly fills?: TextTable;
}

export interface InspectionView {
  readonly grid: Grid;
  /** Selection made by the generator, not an identity inferred from rendered cells. */
  readonly selection?: Readonly<{ label: string; index: number }>;
  readonly defaultLensId: string;
  readonly lenses: readonly InspectionLens[];
}

/** Build optional inspection once from the completed projection. Never infer lenses from fields. */
export function projectInspection<T extends Cell>(
  grid: Grid<T>,
  defaultLensId: string,
  lenses: readonly Lens<T>[]
): InspectionView {
  validate(grid);
  const ids = new Set<string>();
  for (const { id } of lenses) {
    if (!id.trim() || ids.has(id)) throw new Error(`Invalid or duplicate inspection lens: ${id}`);
    ids.add(id);
  }
  if (!ids.has(defaultLensId)) throw new Error(`Missing default inspection lens: ${defaultLensId}`);
  return {
    grid,
    defaultLensId,
    lenses: lenses.map(({ options: { fill, ...options }, read, ...description }) => ({
      ...description,
      options,
      readings: table(grid.cells, read),
      ...(fill && { fills: table(grid.cells, (cell, index) => fill(cell, index, grid)) }),
    })),
  };
}

/** Recover the exact authored readout at a picked plot. */
export function readLens(lens: InspectionLens, index: number): string {
  const { values, indices } = lens.readings;
  if (!Number.isInteger(index) || index < 0 || index >= indices.length)
    throw new RangeError("Plot outside inspection grid");
  return values[indices[index]];
}

/** Bind the selected colors locally so they work after a worker transfer. */
export function lensOptions(lens: InspectionLens): DrawOptions {
  const { fills, options } = lens;
  if (!fills) return options;
  return { ...options, fill: (_, index) => fills.values[fills.indices[index]] };
}
