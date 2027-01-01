import { BeginEvidence, type LifecycleDispatch } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { lifecycleReturn } from "../../../../model/policy/index.js";
import { loadingState } from "./map-summary.js";
import { participant } from "./map-viewer.js";
import { field, matches, method } from "./native.js";

type Current = () => Document | undefined;

function sample(document: Document) {
  const viewer = participant(document);
  if (
    !viewer ||
    method(document.ui, "isInGame")?.() !== true ||
    method(document.ui, "isMultiplayer")?.() !== false
  )
    return;
  const state = document.begin?.();
  if (
    !state ||
    state.loaded !== true ||
    state.attempt.requestId !== undefined ||
    field(state.automation, "isActive") !== false
  )
    return;
  const benchmark = field(state.benchmark, "Game");
  if (benchmark != null && method(benchmark, "isRunning")?.() !== false) return;
  const configuration = document.configuration?.();
  const game = method(configuration, "getGame")?.();
  if (
    field(game, "isHotseat") !== false ||
    field(game, "isNetworkMultiplayer") !== false ||
    field(game, "skipStartButton") !== false
  )
    return;
  const evidence = {
    playerId: viewer.playerId,
    observerId: viewer.observerId,
    turn: viewer.turn,
    mapScript: field(method(configuration, "getMap")?.(), "script"),
    loadingState: loadingState(document.ui, document.loadingStates?.()),
  };
  if (Check(BeginEvidence, evidence)) return { evidence, configuration, attempt: state.attempt };
}

/** Observe an already loaded, manually waiting participant. Never register a later callback. */
export function beginState(document: Document, current: Current) {
  try {
    const target = () => {
      const next = current();
      if (next?.realm === "game" && next.boot === document.boot && next.ui === document.ui)
        return next;
    };
    const before = sample(document);
    if (!before) return;
    const next = target();
    if (!next) return;
    const after = sample(next);
    if (
      after &&
      before.configuration === after.configuration &&
      before.attempt === after.attempt &&
      matches(before.evidence, after.evidence) &&
      target()
    )
      return after.evidence;
  } catch {
    return;
  }
}

export function sendBegin(
  document: Document,
  requestId: string,
  expected: BeginEvidence,
  current: Current
): LifecycleDispatch | "blocked" | "changed" | undefined {
  let attempted = false;
  try {
    const state = document.begin?.();
    if (!state) return;
    const { attempt } = state;
    if (attempt.requestId !== undefined)
      return attempt.requestId === requestId ? { kind: "indeterminate" } : "blocked";
    const notify = method(document.ui, "notifyUIReady");
    if (!notify) return;
    const now = beginState(document, current);
    if (!now) return;
    if (!matches(expected, now)) return "changed";
    // Even a throw can follow a successful notification. Consume before entering native code.
    attempt.requestId = requestId;
    attempted = true;
    return lifecycleReturn(notify());
  } catch {
    if (attempted) return { kind: "indeterminate" };
  }
}
