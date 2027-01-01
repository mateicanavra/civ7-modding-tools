import { RestartEvidence } from "@civ7/controller-wire";
import { Effect } from "effect";
import { Value } from "typebox/value";
import { correlated, type Player } from "../../../../model/policy/index.js";
import type { DispatchInput } from "../dto/index.js";
import { actionTarget, dispatchResult, refused } from "./dispatch.js";

function ineligible(evidence: RestartEvidence, playerId: number) {
  if (
    !Value.Check(RestartEvidence, evidence) ||
    evidence.playerId !== playerId ||
    evidence.observerId !== playerId
  )
    return "inconsistent-observation";
  if (evidence.isMultiplayer || evidence.isNetworkMultiplayer || evidence.isHotseat)
    return "multiplayer";
  if (evidence.isSavedGame) return "saved-game";
  if (evidence.previousAgeCount !== 0) return "previous-age";
  if (evidence.mapScript.toLowerCase().endsWith("huge.civ7map")) return "huge-map";
}

export function restart(play: Player, { requestId }: DispatchInput) {
  return Effect.gen(function* () {
    const target = actionTarget(play, requestId, "restart");
    if (!target) return refused(requestId, "permission-denied");
    const { call, playerId } = target;
    const { restartObserve, restartSend } = play.game;
    if (!restartObserve || !restartSend) return refused(requestId, "unsupported");
    const read = yield* restartObserve({ ...structuredClone(call), expectedPlayerId: playerId });
    if (!correlated(call, read) || read.value.kind !== "observed")
      return refused(requestId, "unavailable");
    const expected = read.value.evidence;
    const reason = ineligible(expected, playerId);
    if (reason) return refused(requestId, reason);

    // The Controller rechecks this snapshot immediately before the native call.
    const receipt = yield* Effect.uninterruptible(
      restartSend(structuredClone({ ...call, expected }))
    );
    return dispatchResult("restart", call, receipt);
  });
}
