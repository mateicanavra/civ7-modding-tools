import { BeginEvidence } from "@civ7/controller-wire";
import { Effect } from "effect";
import { Value } from "typebox/value";
import { correlated, type Player } from "../../../../model/policy/index.js";
import type { DispatchInput } from "../dto/index.js";
import { actionTarget, dispatchResult, refused } from "./dispatch.js";

export function begin(play: Player, { requestId }: DispatchInput) {
  return Effect.gen(function* () {
    const target = actionTarget(play, requestId, "begin");
    if (!target) return refused(requestId, "permission-denied");
    const { call, playerId } = target;
    const { beginObserve, beginSend } = play.game;
    if (!beginObserve || !beginSend) return refused(requestId, "unsupported");
    const read = yield* beginObserve(structuredClone(call));
    if (!correlated(call, read) || read.value.kind !== "observed")
      return refused(requestId, "unavailable");

    // Only this operation verifies manual readiness. A summary can report the same phase.
    const expected = read.value.evidence;
    if (
      !Value.Check(BeginEvidence, expected) ||
      expected.playerId !== playerId ||
      expected.observerId !== playerId
    )
      return refused(requestId, "inconsistent-observation");

    const receipt = yield* Effect.uninterruptible(
      beginSend(structuredClone({ ...call, expected }))
    );
    return dispatchResult("begin", call, receipt);
  });
}
