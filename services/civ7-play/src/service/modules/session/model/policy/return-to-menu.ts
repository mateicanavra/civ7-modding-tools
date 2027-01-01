import { ReturnToMenuEvidence } from "@civ7/controller-wire";
import { Effect } from "effect";
import { Value } from "typebox/value";
import { correlated, type Player } from "../../../../model/policy/index.js";
import type { ReturnToMenuInput } from "../dto/index.js";
import { actionTarget, dispatchResult, refused } from "./dispatch.js";

export function returnToMenu(play: Player, { requestId, expectedTurn }: ReturnToMenuInput) {
  return Effect.gen(function* () {
    const target = actionTarget(play, requestId, "returnToMenu");
    if (!target) return refused(requestId, "permission-denied");
    const { call, playerId } = target;
    const { returnToMenuObserve, returnToMenuSend } = play.game;
    if (!returnToMenuObserve || !returnToMenuSend) return refused(requestId, "unsupported");

    // Only the dedicated observation checks the game mode and event exclusions.
    const read = yield* returnToMenuObserve(structuredClone(call));
    if (!correlated(call, read) || read.value.kind !== "observed")
      return refused(requestId, "unavailable");
    const expected = read.value.evidence;
    if (!Value.Check(ReturnToMenuEvidence, expected))
      return refused(requestId, "inconsistent-observation");
    if (expected.playerId !== playerId || expected.observerId !== playerId)
      return refused(requestId, "player-changed");
    if (expected.turn !== expectedTurn) return refused(requestId, "turn-changed");

    const receipt = yield* Effect.uninterruptible(
      returnToMenuSend(structuredClone({ ...call, expected }))
    );
    return dispatchResult("returnToMenu", call, receipt);
  });
}
