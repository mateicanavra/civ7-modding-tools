import { type LifecycleDispatch, RestartEvidence } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { loadingState } from "./map-summary.js";
import { mapIdentity, sameMapIdentity } from "./map-viewer.js";
import { field, matches, method } from "./native.js";

type Current = () => Document | undefined;

function sample(document: Document, configuration: unknown, states: unknown, player: number) {
  const viewer = mapIdentity(document, player);
  if (!viewer || method(document.ui, "isInGame")?.() !== true) return;
  const game = method(configuration, "getGame")?.();
  const evidence = {
    playerId: viewer.playerId,
    observerId: viewer.observerId,
    turn: viewer.turn,
    mapScript: field(method(configuration, "getMap")?.(), "script"),
    previousAgeCount: field(game, "previousAgeCount"),
    isSavedGame: field(game, "isSavedGame"),
    isNetworkMultiplayer: field(game, "isNetworkMultiplayer"),
    isHotseat: field(game, "isHotseat"),
    isMultiplayer: method(document.ui, "isMultiplayer")?.(),
    loadingState: loadingState(document.ui, states),
  };
  if (Check(RestartEvidence, evidence)) return { viewer, evidence };
}

/** Read the pause menu's guards from the same active game before and after sampling. */
export function restartState(document: Document, player: number, current: Current) {
  try {
    const configuration = document.configuration?.();
    const states = document.loadingStates?.();
    const target = () => {
      const next = current();
      if (
        next?.realm === "game" &&
        next.boot === document.boot &&
        next.ui === document.ui &&
        next.configuration?.() === configuration &&
        next.loadingStates?.() === states
      )
        return next;
    };
    const before = sample(document, configuration, states, player);
    if (!before) return;
    const next = target();
    if (!next) return;
    const after = sample(next, configuration, states, player);
    if (!after || !matches(before.evidence, after.evidence)) return;
    const last = target();
    if (!last) return;
    const viewer = mapIdentity(last, player);
    if (
      viewer &&
      viewer.gameplayMap === before.viewer.gameplayMap &&
      sameMapIdentity(before.viewer, viewer) &&
      target()
    )
      return before.evidence;
  } catch {
    return;
  }
}

export function sendRestart(
  document: Document,
  requestId: string,
  expected: RestartEvidence,
  current: Current
): LifecycleDispatch | "blocked" | "changed" | undefined {
  let attempted = false;
  try {
    const binding = document.restart?.();
    if (!binding) return;
    const { attempts, network } = binding;
    if (attempts.has(requestId)) return { kind: "indeterminate" };
    const restart = method(network, "restartGame");
    if (!restart) return;
    const now = restartState(document, expected.playerId, current);
    if (!now) return;
    if (!matches(expected, now)) return "changed";
    if (
      now.previousAgeCount !== 0 ||
      now.isSavedGame ||
      now.isNetworkMultiplayer ||
      now.isHotseat ||
      now.isMultiplayer ||
      now.mapScript.toLowerCase().endsWith("huge.civ7map")
    )
      return "blocked";
    const latest = current()?.restart?.();
    if (!latest || latest.network !== network || latest.attempts !== attempts) return;
    const last = current();
    if (last?.realm !== "game" || last.boot !== document.boot) return;
    // Consume before invoking. A thrown call may already have requested a new document.
    attempts.add(requestId);
    attempted = true;
    const result = restart();
    return result === undefined ? { kind: "dispatched" } : { kind: "indeterminate" };
  } catch {
    if (attempted) return { kind: "indeterminate" };
  }
}
