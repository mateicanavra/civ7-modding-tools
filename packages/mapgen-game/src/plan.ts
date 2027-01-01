import type { RiverWriteIntent } from "@civ7/adapter";

/** Portable names checked against the official module by the loader. */
export type Cell = {
  /** HexMap writes base terrain only. Express navigability through Proposal.rivers. */
  terrain: "Ocean" | "Coast" | "Flat" | "Rough" | "Mountainous";
  biome: "Ocean" | "Desert" | "Grassland" | "Plains" | "Tropical" | "Tundra";
  feature?: "None" | "Volcano";
  region: number;
  elevation: number;
  rain: number;
};
export type ResourceJob = {
  id: number;
  name: string;
  count: number;
  minimum: number;
  eligible: number[];
};
export type Deposits = {
  jobs: ResourceJob[];
  region: (plot: number) => number;
  place: (plot: number, id: number) => boolean;
};
export type Wonder = {
  type: string;
  first: boolean;
  requested: boolean;
  chance: number;
  chanceRoll: number;
  roll: number;
  key: number;
  direction: number;
  size: number;
};
type Coord = Readonly<{ x: number; y: number }>;
export type Wonders = {
  count: number;
  definitions: Wonder[];
  distance: (a: Coord, b: Coord) => number;
  accept: (t: Coord, d: Wonder) => boolean;
  stamp: (t: Coord, d: Wonder) => boolean;
};
export type Plot = {
  passable: boolean;
  coast: boolean;
  ocean: boolean;
  river: boolean;
  nav: boolean;
  fresh: boolean;
  tags: string[];
  resource?: string;
};
export type Seats = {
  plots: Plot[];
  regions: { i: number; native: number; region: number }[][];
  wants: [string, number][][];
  required: number;
  desired: number;
};
export type CoverIntent = {
  plot: number;
  name: string;
  water?: "lake" | "marine";
  nearRiver?: boolean;
};
/** Optional policies receive facts and narrow placement callbacks, never a game global. */
export type Proposal = {
  cell: (index: number) => Cell;
  rivers?: readonly {
    plot: number;
    receiver: number;
    riverClass: RiverWriteIntent["riverClass"];
  }[];
  cover?: readonly CoverIntent[];
  wonders?: (input: Wonders) => unknown;
  deposits?: (input: Deposits) => unknown;
  fertility?: (p: Plot, index: number, base: number) => number;
  seats?: (input: Seats) => number[] | null;
};
