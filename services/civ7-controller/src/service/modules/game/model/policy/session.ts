import type { GameSessionEvidence } from "@civ7/controller-wire/values";
import type { Document } from "../../../../base.js";
import { beginState } from "./begin.js";
import { loadingState } from "./map-summary.js";
import { participant } from "./map-viewer.js";
import { field, method } from "./native.js";

// Optional bindings become available independently during loading.
function read<T>(sample: () => T): T | undefined {
  try {
    return sample();
  } catch {
    return;
  }
}

function viewer(document: Document): GameSessionEvidence["viewer"] {
  const player = participant(document);
  if (player) return { kind: "participant", playerId: player.playerId, turn: player.turn };
  const ids = document.map?.()?.playerIds;
  const observer = field(ids, "OBSERVER_ID");
  const none = field(ids, "NO_PLAYER");
  if (
    Number.isSafeInteger(observer) &&
    Number.isSafeInteger(none) &&
    observer !== none &&
    field(document.gameContext, "localObserverID") === observer &&
    document.manager?.isGameActive() === true
  )
    return { kind: "observer" };
}

function sample(document: Document) {
  return {
    inLoading: read(() => method(document.ui, "isInLoading")?.()),
    state: read(() => loadingState(document.ui, document.loadingStates?.())),
    viewer: read(() => viewer(document)),
  };
}

export function observeSession(document: Document, current: () => Document | undefined) {
  const before = sample(document);
  const waiting =
    before.state === "WaitingForUIReady" && before.viewer?.kind === "participant"
      ? beginState(document, current)
      : undefined;
  const next = current();
  if (next?.realm !== "game" || next.boot !== document.boot || next.ui !== document.ui) return;
  const after = sample(next);
  if (current()?.boot !== document.boot) return;
  const evidence: GameSessionEvidence = {};
  if (typeof before.inLoading === "boolean" && before.inLoading === after.inLoading)
    evidence.inLoading = before.inLoading;
  if (before.state && before.state === after.state) evidence.loadingState = before.state;
  const first = before.viewer;
  const last = after.viewer;
  if (first?.kind === "observer" && last?.kind === "observer") evidence.viewer = first;
  if (
    first?.kind === "participant" &&
    last?.kind === "participant" &&
    first.playerId === last.playerId &&
    first.turn === last.turn
  ) {
    evidence.viewer = first;
    if (
      waiting &&
      evidence.loadingState === waiting.loadingState &&
      waiting.playerId === first.playerId &&
      waiting.turn === first.turn
    )
      evidence.manualBegin = true;
  }
  if (Object.keys(evidence).length) return evidence;
}
