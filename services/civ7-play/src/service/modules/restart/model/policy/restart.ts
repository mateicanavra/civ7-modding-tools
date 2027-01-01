import { RestartDispatch, RestartEvidence } from "@civ7/controller-wire";
import { Effect } from "effect";
import { Value } from "typebox/value";
import { correlated, type Player } from "../../../../model/policy/index.js";
import type { Input, Outcome } from "../dto/index.js";

function refused(requestId: string, reason: string): Outcome {
  return { requestId, dispatch: "not-dispatched", reason };
}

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

export function send(play: Player, { requestId }: Input) {
  return Effect.gen(function* () {
    const playerId = play.playerId;
    if (!play.allows("read") || !play.allows("restart") || playerId === undefined)
      return refused(requestId, "permission-denied");
    const call = play.observe(requestId);
    const { epoch, boot } = call.target;
    if (!Number.isSafeInteger(epoch) || epoch < 1 || boot.length > 128)
      return refused(requestId, "permission-denied");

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
    if (receipt.status === "refused" || receipt.status === "unavailable")
      return refused(requestId, "not-sent");
    if (correlated(call, receipt)) {
      if (receipt.value.kind === "refused") return refused(requestId, receipt.value.reason);
      if (Value.Check(RestartDispatch, receipt.value) && receipt.value.kind === "dispatched")
        return { requestId, dispatch: "sent", reason: "restart-dispatched" } satisfies Outcome;
    }
    return {
      requestId,
      dispatch: "indeterminate",
      reason: "dispatch-unverified",
    } satisfies Outcome;
  });
}
