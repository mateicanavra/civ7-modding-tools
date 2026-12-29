import {
  containsVisibilityBounds,
  isVisibilityBounds,
  MapGridEvidence,
  type VisibilityQuery,
} from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { mapViewer, sameViewer } from "./map-viewer.js";
import { field, method } from "./native.js";

/** Preserve the native type keys. The UI can label a coast as a lake or omit a marine biome. */
export function mapGrid(
  document: Document,
  { expectedPlayerId, bounds }: VisibilityQuery,
  current: () => Document | undefined
): MapGridEvidence | undefined {
  try {
    if (!isVisibilityBounds(bounds)) return;
    const before = mapViewer(document, expectedPlayerId);
    if (!before || !containsVisibilityBounds(before.mapSize, bounds)) return;
    const { playerId, observerId, turn, mapSize, gameplayMap, visible, revealed, hidden } = before;
    const read = method(gameplayMap, "getRevealedState");
    if (!read) return;
    const sight = (x: number, y: number) => {
      const state = read(playerId, x, y);
      if (state === visible) return "visible";
      if (state === revealed) return "revealed";
      if (state === hidden) return "hidden";
    };
    const unchanged = () => {
      const next = current();
      if (next?.realm !== "game" || next.boot !== document.boot) return false;
      const after = mapViewer(next, expectedPlayerId);
      return after?.gameplayMap === gameplayMap && sameViewer(before, after);
    };

    const plots: MapGridEvidence["plots"] = [];
    for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
      for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
        const visibility = sight(x, y);
        if (!visibility) return;
        if (visibility !== "visible") {
          plots.push({ x, y, visibility });
          continue;
        }
        // Binding a native member and refreshing the viewer can themselves change sight.
        const getTerrain = method(gameplayMap, "getTerrainType");
        if (!getTerrain || !unchanged() || sight(x, y) !== "visible") return;
        const terrain = getTerrain(x, y);
        if (!Number.isSafeInteger(terrain) || terrain < 0) return;
        const terrainRow = method(field(document.gameInfo, "Terrains"), "lookup")?.(terrain);
        const terrainType = field(terrainRow, "TerrainType");
        if (typeof terrainType !== "string" || sight(x, y) !== "visible") return;
        const getBiome = method(gameplayMap, "getBiomeType");
        if (!getBiome || !unchanged() || sight(x, y) !== "visible") return;
        const biome = getBiome(x, y);
        if (!Number.isSafeInteger(biome) || biome < 0) return;
        const biomeRow = method(field(document.gameInfo, "Biomes"), "lookup")?.(biome);
        const biomeType = field(biomeRow, "BiomeType");
        if (typeof biomeType !== "string") return;
        plots.push({ x, y, visibility, terrainType, biomeType });
      }
    }
    // A later read can change a cell we already sampled without changing the totals.
    for (const plot of plots) {
      if (sight(plot.x, plot.y) !== plot.visibility) return;
    }
    if (!unchanged()) return;
    const evidence = { playerId, observerId, turn, mapSize, bounds, plots };
    if (Check(MapGridEvidence, evidence)) return evidence;
  } catch {
    return;
  }
}
