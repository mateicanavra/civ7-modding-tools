import { type Static, Type } from "typebox";
import { Check } from "typebox/value";
import { ComponentId } from "./observations.js";
import { VisibilityEvidence } from "./visibility.js";

const closed = { additionalProperties: false };
export const maxPathPlots = 512;
const { playerId, observerId, turn, mapSize } = VisibilityEvidence.properties;
const unitId = Type.Object(
  { ...ComponentId.properties, type: Type.Integer({ minimum: 0, maximum: 2147483647 }) },
  closed
);
const coordinate = Type.Integer({ minimum: 0, maximum: 2147483646 });
const point = Type.Object({ x: coordinate, y: coordinate }, closed);
export const UnitPathQuery = Type.Object(
  { expectedPlayerId: playerId, unitId, destination: point },
  closed
);
export type UnitPathQuery = Static<typeof UnitPathQuery>;
export const UnitPathEvidence = Type.Object(
  {
    playerId,
    observerId,
    turn,
    mapSize,
    unitId,
    origin: point,
    destination: point,
    plots: Type.Array(point, { minItems: 2, maxItems: maxPathPlots }),
  },
  closed
);
export type UnitPathEvidence = Static<typeof UnitPathEvidence>;

function same(a: UnitPathQuery["destination"], b: UnitPathQuery["destination"]) {
  return a.x === b.x && a.y === b.y;
}

/** Native adjacency and visibility are established in the game document. */
export function matchesUnitPath(query: UnitPathQuery, evidence: UnitPathEvidence) {
  if (!Check(UnitPathQuery, query) || !Check(UnitPathEvidence, evidence)) return false;
  const { playerId, observerId, unitId, origin, destination, plots, mapSize } = evidence;
  return (
    playerId === query.expectedPlayerId &&
    observerId === playerId &&
    unitId.owner === playerId &&
    unitId.owner === query.unitId.owner &&
    unitId.id === query.unitId.id &&
    unitId.type === query.unitId.type &&
    same(destination, query.destination) &&
    same(origin, plots[0]) &&
    same(destination, plots[plots.length - 1]) &&
    plots.every(({ x, y }) => x < mapSize.width && y < mapSize.height) &&
    new Set(plots.map(({ x, y }) => `${x},${y}`)).size === plots.length
  );
}
