import {
  matchesUnitPath,
  maxPathPlots,
  type UnitPathEvidence,
  type UnitPathQuery,
} from "@civ7/controller-wire/values";
import type { Document } from "../../../../base.js";
import { mapViewer, sameViewer } from "./map-viewer.js";
import { field, method } from "./native.js";

type Point = UnitPathQuery["destination"];
type Size = UnitPathEvidence["mapSize"];

function point(raw: unknown, size: Size): Point | undefined {
  const x = field(raw, "x");
  const y = field(raw, "y");
  if (
    typeof x === "number" &&
    Number.isInteger(x) &&
    x >= 0 &&
    x < size.width &&
    typeof y === "number" &&
    Number.isInteger(y) &&
    y >= 0 &&
    y < size.height
  )
    return { x, y };
}

function resolveUnit(units: unknown, requested: UnitPathQuery["unitId"], size: Size) {
  const unit = method(units, "get")?.({ ...requested });
  const id = field(unit, "id");
  if (
    field(id, "owner") !== requested.owner ||
    field(id, "id") !== requested.id ||
    field(id, "type") !== requested.type
  )
    return;
  // Native objects may be live views. Copy the coordinates before asking for the path.
  const origin = point(field(unit, "location"), size);
  if (origin) return { id, origin };
}

/** Accept only a complete, visible path from this unit's current plot. Never request movement. */
export function unitPath(
  document: Document,
  query: UnitPathQuery,
  current: () => Document | undefined
): UnitPathEvidence | undefined {
  try {
    const { expectedPlayerId, unitId, destination } = query;
    if (unitId.owner !== expectedPlayerId) return;
    const before = mapViewer(document, expectedPlayerId);
    if (!before) return;
    const { playerId, observerId, turn, mapSize, gameplayMap, visible } = before;
    if (!point(destination, mapSize)) return;
    const subject = resolveUnit(document.units, unitId, mapSize);
    if (!subject) return;
    const { origin } = subject;
    const state = method(gameplayMap, "getRevealedState");
    const location = method(gameplayMap, "getLocationFromIndex");
    const indexOf = method(gameplayMap, "getIndexFromLocation");
    const distance = method(gameplayMap, "getPlotDistance");
    if (!state || !location || !indexOf || !distance) return;
    const isVisible = ({ x, y }: Point) => state(playerId, x, y) === visible;
    if (
      (origin.x === destination.x && origin.y === destination.y) ||
      !isVisible(origin) ||
      !isVisible(destination)
    )
      return;

    const result = method(document.units, "getPathTo")?.(subject.id, { ...destination });
    const indices = field(result, "plots");
    if (!Array.isArray(indices) || indices.length < 2 || indices.length > maxPathPlots) return;
    const plots: Point[] = [];
    for (const index of indices) {
      if (!Number.isSafeInteger(index) || index < 0 || index >= mapSize.width * mapSize.height)
        return;
      const plot = point(location(index), mapSize);
      if (!plot || indexOf(plot) !== index || !isVisible(plot)) return;
      const last = plots[plots.length - 1];
      if (last && distance(last.x, last.y, plot.x, plot.y) !== 1) return;
      plots.push(plot);
    }

    const next = current();
    if (next?.realm !== "game" || next.boot !== document.boot) return;
    const after = resolveUnit(next.units, unitId, mapSize);
    if (!after || after.origin.x !== origin.x || after.origin.y !== origin.y) return;
    if (!sameViewer(before, mapViewer(next, expectedPlayerId))) return;
    const evidence = { playerId, observerId, turn, mapSize, unitId, origin, destination, plots };
    if (matchesUnitPath(query, evidence)) return evidence;
  } catch {
    return;
  }
}
