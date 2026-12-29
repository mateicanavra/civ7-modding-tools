import { type Static, Type } from "typebox";
import { Check } from "typebox/value";

const closed = { additionalProperties: false };
const maxPlots = 512;
const maxDimension = 2147483647;
const nonnegative = Type.Integer({ minimum: 0, maximum: maxDimension });
const dimension = Type.Integer({ minimum: 1, maximum: maxDimension });
const player = Type.Integer({ minimum: 0, maximum: 1024 });
const count = Type.Integer({ minimum: 0, maximum: maxPlots });
const size = { width: dimension, height: dimension };

export const VisibilityBounds = Type.Object({ x: nonnegative, y: nonnegative, ...size }, closed);
export type VisibilityBounds = Static<typeof VisibilityBounds>;
export const VisibilityQuery = Type.Object(
  { expectedPlayerId: player, bounds: VisibilityBounds },
  closed
);
export type VisibilityQuery = Static<typeof VisibilityQuery>;
const sample = {
  playerId: player,
  observerId: player,
  turn: nonnegative,
  mapSize: Type.Object(size, closed),
  bounds: VisibilityBounds,
};
export const VisibilityEvidence = Type.Object(
  {
    ...sample,
    counts: Type.Object({ hidden: count, revealed: count, visible: count }, closed),
  },
  closed
);
export type VisibilityEvidence = Static<typeof VisibilityEvidence>;

const coordinate = { x: nonnegative, y: nonnegative };
const plot = Type.Union([
  Type.Object(
    { ...coordinate, visibility: Type.Union([Type.Literal("hidden"), Type.Literal("revealed")]) },
    closed
  ),
  Type.Object(
    {
      ...coordinate,
      visibility: Type.Literal("visible"),
      terrainType: Type.String({ pattern: "^TERRAIN_[A-Za-z0-9_]+$", maxLength: 128 }),
      biomeType: Type.String({ pattern: "^BIOME_[A-Za-z0-9_]+$", maxLength: 128 }),
    },
    closed
  ),
]);
export const MapGridEvidence = Type.Object(
  { ...sample, plots: Type.Array(plot, { minItems: 1, maxItems: maxPlots }) },
  closed
);
export type MapGridEvidence = Static<typeof MapGridEvidence>;

export function isVisibilityBounds(bounds: unknown): bounds is VisibilityBounds {
  return (
    Check(VisibilityBounds, bounds) &&
    bounds.x + bounds.width <= maxDimension &&
    bounds.y + bounds.height <= maxDimension &&
    bounds.width * bounds.height <= maxPlots
  );
}

export function containsVisibilityBounds(
  mapSize: unknown,
  bounds: VisibilityBounds
): mapSize is VisibilityEvidence["mapSize"] {
  return (
    Check(VisibilityEvidence.properties.mapSize, mapSize) &&
    bounds.x + bounds.width <= mapSize.width &&
    bounds.y + bounds.height <= mapSize.height
  );
}

function matchesRectangle(query: VisibilityQuery, evidence: VisibilityEvidence | MapGridEvidence) {
  const { bounds, playerId, observerId, mapSize } = evidence;
  return (
    isVisibilityBounds(query.bounds) &&
    playerId === query.expectedPlayerId &&
    observerId === playerId &&
    bounds.x === query.bounds.x &&
    bounds.y === query.bounds.y &&
    bounds.width === query.bounds.width &&
    bounds.height === query.bounds.height &&
    containsVisibilityBounds(mapSize, bounds)
  );
}

export function matchesVisibility(query: VisibilityQuery, evidence: VisibilityEvidence) {
  if (!Check(VisibilityEvidence, evidence) || !matchesRectangle(query, evidence)) return false;
  const { bounds, counts } = evidence;
  return counts.hidden + counts.revealed + counts.visible === bounds.width * bounds.height;
}

/** Exact row-major coordinates exclude duplicates, omissions and out-of-window cells. */
export function matchesMapGrid(query: VisibilityQuery, evidence: MapGridEvidence) {
  if (!Check(MapGridEvidence, evidence) || !matchesRectangle(query, evidence)) return false;
  const { bounds, plots } = evidence;
  return (
    plots.length === bounds.width * bounds.height &&
    plots.every(
      ({ x, y }, index) =>
        x === bounds.x + (index % bounds.width) && y === bounds.y + Math.floor(index / bounds.width)
    )
  );
}
