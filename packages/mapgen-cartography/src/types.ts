/** One projected tile. Additional recipe fields remain available to the caller's fill. */
export interface Cell {
  readonly ground: string;
  readonly biome: string;
  readonly feature?: string;
  readonly peak?: boolean;
  readonly volcano?: boolean;
  readonly lake?: boolean;
  readonly wonder?: boolean | string;
  /** 0 absent, 1 minor, 2 navigable. Class alone does not supply a route. */
  readonly river?: number;
  readonly to?: number;
  readonly resource?: string;
}

export interface Geometry {
  readonly width: number;
  readonly height: number;
  readonly wrap: boolean;
}

export interface Grid<T extends Cell = Cell> extends Geometry {
  readonly cells: readonly T[];
  readonly founders?: readonly { readonly index: number }[];
}

export type Point = [number, number];

export interface Camera {
  readonly center?: readonly [number, number];
  /** Tile width in logical pixels. */
  readonly scale?: number;
}

export interface Frame {
  readonly scale: number;
  point(index: number): Point;
  /** Crop-relative logical pixels. Returns -1 outside the drawn tiles. */
  at(x: number, y: number): number;
}

export interface DrawOptions<T extends Cell = Cell> extends Camera {
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly fill?: (cell: T, index: number, grid: Grid<T>) => string;
  readonly details?: boolean;
  readonly streams?: boolean;
  readonly gridlines?: boolean;
  readonly markers?: boolean;
  readonly resources?: boolean;
  readonly focus?: number;
  readonly focusRadius?: number;
}

/** Common subset of a browser, offscreen or print canvas. No DOM runtime required. */
export interface DrawingContext {
  readonly canvas: { readonly width: number; readonly height: number };
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  lineJoin: string;
  lineCap: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
  beginPath(): void;
  closePath(): void;
  clip(): void;
  fill(): void;
  stroke(): void;
  rect(x: number, y: number, w: number, h: number): void;
  roundRect(x: number, y: number, w: number, h: number, radius: number): void;
  arc(x: number, y: number, r: number, start: number, end: number): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number, maxWidth: number): void;
  measureText(text: string): { width: number };
}
