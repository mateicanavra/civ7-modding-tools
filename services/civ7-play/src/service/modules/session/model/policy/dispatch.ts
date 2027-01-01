import { LifecycleDispatch } from "@civ7/controller-wire";
import { Value } from "typebox/value";
import { correlated, type Player } from "../../../../model/policy/index.js";
import type { DispatchReceipt, Observation } from "../../../../model/ports/index.js";
import type { DispatchOutcome } from "../dto/index.js";

type Action = "begin" | "restart" | "returnToMenu";

export function actionTarget(play: Player, requestId: string, action: Action) {
  const playerId = play.playerId;
  if (!play.allows("read") || !play.allows(action) || playerId === undefined) return;
  const call = play.observe(requestId);
  const { epoch, boot } = call.target;
  if (!Number.isSafeInteger(epoch) || epoch < 1 || boot.length > 128) return;
  return { call, playerId };
}

export function refused(requestId: string, reason: string): DispatchOutcome {
  return { requestId, dispatch: "not-dispatched", reason };
}

/** A missing or unrelated reply after the send cannot establish refusal or authorize a retry. */
export function dispatchResult(
  action: Action,
  call: Observation,
  receipt: DispatchReceipt
): DispatchOutcome {
  const { requestId } = call;
  if (receipt.status === "refused" || receipt.status === "unavailable")
    return refused(requestId, "not-sent");
  if (correlated(call, receipt)) {
    if (receipt.value.kind === "refused") return refused(requestId, receipt.value.reason);
    if (Value.Check(LifecycleDispatch, receipt.value) && receipt.value.kind === "dispatched")
      return {
        requestId,
        dispatch: "sent",
        reason: action === "returnToMenu" ? "return-to-menu-dispatched" : `${action}-dispatched`,
      };
  }
  return { requestId, dispatch: "indeterminate", reason: "dispatch-unverified" };
}
