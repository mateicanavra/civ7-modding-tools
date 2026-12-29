import {
  containsVisibilityBounds,
  isVisibilityBounds,
  type VisibilityEvidence,
  type VisibilityQuery,
} from "@civ7/controller-wire/values";
import type { Document } from "../../../../base.js";
import { mapViewer, sameViewer } from "./map-viewer.js";
import { method } from "./native.js";

/** The expected player only constrains the local viewer. Never select a player from the request. */
export function mapVisibility(
  document: Document,
  query: VisibilityQuery,
  current: () => Document | undefined
): VisibilityEvidence | undefined {
  try {
    const { bounds } = query;
    if (!isVisibilityBounds(bounds)) return;
    const before = mapViewer(document, query.expectedPlayerId);
    if (!before || !containsVisibilityBounds(before.mapSize, bounds)) return;
    const { playerId, observerId, turn, mapSize, hidden, revealed, visible } = before;
    const read = method(before.gameplayMap, "getRevealedState");
    if (!read) return;
    const counts = { hidden: 0, revealed: 0, visible: 0 };
    for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
      for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
        const state = read(playerId, x, y);
        if (state === hidden) counts.hidden++;
        else if (state === revealed) counts.revealed++;
        else if (state === visible) counts.visible++;
        else return;
      }
    }
    const next = current();
    if (next?.realm !== "game" || next.boot !== document.boot) return;
    if (!sameViewer(before, mapViewer(next, query.expectedPlayerId))) return;
    return { playerId, observerId, turn, mapSize, bounds, counts };
  } catch {
    return;
  }
}
