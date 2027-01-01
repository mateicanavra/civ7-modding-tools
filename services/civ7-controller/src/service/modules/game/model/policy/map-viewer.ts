import { VisibilityEvidence } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { field, method } from "./native.js";

export function participant(document: Document, expectedPlayerId?: number) {
  if (document.manager?.isGameActive() !== true || field(document.autoplay, "isActive") !== false)
    return;
  const playerId = field(document.gameContext, "localPlayerID");
  const observerId = field(document.gameContext, "localObserverID");
  const turn = field(document.game, "turn");
  if (
    !Check(VisibilityEvidence.properties.playerId, playerId) ||
    (expectedPlayerId !== undefined && playerId !== expectedPlayerId) ||
    observerId !== playerId ||
    typeof turn !== "number" ||
    !Number.isSafeInteger(turn) ||
    turn < 0
  )
    return;

  const bindings = document.map?.();
  if (!bindings) return;
  const { players, playerIds } = bindings;
  const noPlayer = field(playerIds, "NO_PLAYER");
  const observer = field(playerIds, "OBSERVER_ID");
  if (
    !Number.isSafeInteger(noPlayer) ||
    !Number.isSafeInteger(observer) ||
    playerId === noPlayer ||
    playerId === observer ||
    method(players, "isParticipant")?.(playerId) !== true
  )
    return;
  return { playerId, observerId, turn, bindings };
}

export function mapIdentity(document: Document, expectedPlayerId: number) {
  const viewer = participant(document, expectedPlayerId);
  if (!viewer) return;
  const {
    playerId,
    observerId,
    turn,
    bindings: { gameplayMap },
  } = viewer;
  const mapSize = {
    width: method(gameplayMap, "getGridWidth")?.(),
    height: method(gameplayMap, "getGridHeight")?.(),
  };
  if (!Check(VisibilityEvidence.properties.mapSize, mapSize)) return;
  return { playerId, observerId, turn, mapSize, gameplayMap };
}

export function mapViewer(document: Document, expectedPlayerId: number) {
  const identity = mapIdentity(document, expectedPlayerId);
  if (!identity) return;
  const revealedStates = document.revealedStates?.();
  const hidden = field(revealedStates, "HIDDEN");
  const revealed = field(revealedStates, "REVEALED");
  const visible = field(revealedStates, "VISIBLE");
  const states = [hidden, revealed, visible];
  if (
    new Set(states).size !== 3 ||
    !(
      states.every(Number.isSafeInteger) ||
      states.every((value) => typeof value === "string" && value.length > 0)
    )
  )
    return;
  return { ...identity, hidden, revealed, visible };
}

type Identity = NonNullable<ReturnType<typeof mapIdentity>>;
type Viewer = NonNullable<ReturnType<typeof mapViewer>>;

export function sameMapIdentity(before: Identity, after: Identity) {
  return (
    before.playerId === after.playerId &&
    before.observerId === after.observerId &&
    before.turn === after.turn &&
    before.mapSize.width === after.mapSize.width &&
    before.mapSize.height === after.mapSize.height
  );
}

export function sameViewer(before: Viewer, after: Viewer | undefined) {
  return (
    after !== undefined &&
    sameMapIdentity(before, after) &&
    before.hidden === after.hidden &&
    before.revealed === after.revealed &&
    before.visible === after.visible
  );
}
