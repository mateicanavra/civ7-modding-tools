import { MapSummaryEvidence, type MapSummaryQuery } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { mapIdentity, sameMapIdentity } from "./map-viewer.js";
import { field, method } from "./native.js";

function reportedMap(configuration: unknown) {
  const map = method(configuration, "getMap")?.();
  return {
    mapScript: field(map, "script"),
    mapSeed: field(map, "mapSeed"),
    gameSeed: field(method(configuration, "getGame")?.(), "gameSeed"),
  };
}

export function loadingState(ui: unknown, states: unknown) {
  const names = ["WaitingForUIReady", "WaitingToStart", "GameStarted"] as const;
  const codes = names.map((name) => field(states, name));
  if (!codes.every(Number.isSafeInteger) || new Set(codes).size !== names.length) return;
  const state = method(ui, "getGameLoadingState")?.();
  return names[codes.indexOf(state)];
}

/** The current configuration identifies a script path, not the bytes used at generation. */
export function mapSummary(
  document: Document,
  { expectedPlayerId }: MapSummaryQuery,
  current: () => Document | undefined
): MapSummaryEvidence | undefined {
  const target = () => {
    const next = current();
    if (next?.realm === "game" && next.boot === document.boot && next.ui === document.ui)
      return next;
  };
  try {
    const before = mapIdentity(document, expectedPlayerId);
    if (!before || !target()) return;
    const { playerId, observerId, turn, mapSize } = before;
    const configuration = document.configuration?.();
    const states = document.loadingStates?.();
    const evidence = {
      playerId,
      observerId,
      turn,
      mapSize,
      loadingState: loadingState(document.ui, states),
      ...reportedMap(configuration),
    };
    if (!Check(MapSummaryEvidence, evidence)) return;
    const next = target();
    if (!next || next.configuration?.() !== configuration || next.loadingStates?.() !== states)
      return;
    const again = reportedMap(configuration);
    if (
      again.mapScript !== evidence.mapScript ||
      again.mapSeed !== evidence.mapSeed ||
      again.gameSeed !== evidence.gameSeed ||
      loadingState(next.ui, states) !== evidence.loadingState
    )
      return;
    const fresh = target();
    if (!fresh) return;
    const after = mapIdentity(fresh, expectedPlayerId);
    if (!after || after.gameplayMap !== before.gameplayMap || !sameMapIdentity(before, after))
      return;
    const last = target();
    if (last?.configuration?.() === configuration && last?.loadingStates?.() === states && target())
      return evidence;
  } catch {
    return;
  }
}
