import { VisibilityEvidence } from "@civ7/controller-wire/values";
import { Check } from "typebox/value";
import type { Document } from "../../../../base.js";
import { field, method } from "./native.js";

export function mapViewer(document: Document, expectedPlayerId: number) {
  if (document.manager?.isGameActive() !== true || field(document.autoplay, "isActive") !== false)
    return;
  const playerId = field(document.gameContext, "localPlayerID");
  const observerId = field(document.gameContext, "localObserverID");
  const turn = field(document.game, "turn");
  if (
    playerId !== expectedPlayerId ||
    observerId !== playerId ||
    typeof turn !== "number" ||
    !Number.isSafeInteger(turn) ||
    turn < 0
  )
    return;

  const bindings = document.visibility?.();
  if (!bindings) return;
  const { gameplayMap, players, playerIds, revealedStates } = bindings;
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
  const mapSize = {
    width: method(gameplayMap, "getGridWidth")?.(),
    height: method(gameplayMap, "getGridHeight")?.(),
  };
  if (!Check(VisibilityEvidence.properties.mapSize, mapSize)) return;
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
  return { playerId, observerId, turn, mapSize, hidden, revealed, visible, gameplayMap };
}

type Viewer = NonNullable<ReturnType<typeof mapViewer>>;

export function sameViewer(before: Viewer, after: Viewer | undefined) {
  return (
    after !== undefined &&
    before.playerId === after.playerId &&
    before.observerId === after.observerId &&
    before.turn === after.turn &&
    before.mapSize.width === after.mapSize.width &&
    before.mapSize.height === after.mapSize.height &&
    before.hidden === after.hidden &&
    before.revealed === after.revealed &&
    before.visible === after.visible
  );
}
