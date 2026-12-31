import { MapSummaryEvidence, type MapSummaryQuery } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { mapIdentity, sameMapIdentity } from "./map-viewer.js";
import { field, method } from "./native.js";

function reportedSeeds(configuration: unknown) {
  return {
    mapSeed: field(method(configuration, "getMap")?.(), "mapSeed"),
    gameSeed: field(method(configuration, "getGame")?.(), "gameSeed"),
  };
}

/** Read the pause menu's configuration pair, without inferring how the map was generated. */
export function mapSummary(
  document: Document,
  { expectedPlayerId }: MapSummaryQuery,
  current: () => Document | undefined
): MapSummaryEvidence | undefined {
  const target = () => {
    const next = current();
    if (next?.realm === "game" && next.boot === document.boot) return next;
  };
  try {
    const before = mapIdentity(document, expectedPlayerId);
    if (!before || !target()) return;
    const { playerId, observerId, turn, mapSize } = before;
    const configuration = document.configuration?.();
    const evidence = { playerId, observerId, turn, mapSize, ...reportedSeeds(configuration) };
    if (!Check(MapSummaryEvidence, evidence)) return;
    const next = target();
    if (!next || next.configuration?.() !== configuration) return;
    const again = reportedSeeds(configuration);
    if (again.mapSeed !== evidence.mapSeed || again.gameSeed !== evidence.gameSeed) return;
    const fresh = target();
    if (!fresh) return;
    const after = mapIdentity(fresh, expectedPlayerId);
    if (!after || after.gameplayMap !== before.gameplayMap || !sameMapIdentity(before, after))
      return;
    if (target()?.configuration?.() === configuration && target()) return evidence;
  } catch {
    return;
  }
}
