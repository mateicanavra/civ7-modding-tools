import { Value } from "typebox/value";
import type { Context } from "../../base.js";
import { Invocation } from "../dto/index.js";
import type { Observation, Receipt } from "../ports/index.js";

export function player(context: Context) {
  const caller = context.invocation;
  const valid = Value.Check(Invocation, caller) && caller.target.realm === "game";
  return {
    game: context.deps.controller.game,
    playerId: valid ? caller.playerId : undefined,
    allows: (permission: Invocation["permissions"][number]) =>
      valid && caller.permissions.includes(permission),
    observe: (requestId: string): Observation => ({ requestId, target: { ...caller.target } }),
  };
}
export type Player = ReturnType<typeof player>;

/** Never substitute a later boot or connection when a dispatched action is unresolved. */
export function correlated<A>(
  call: Observation,
  receipt: Receipt<A>
): receipt is Extract<Receipt<A>, { status: "matched" }> {
  return (
    receipt.status === "matched" &&
    receipt.requestId === call.requestId &&
    receipt.target.realm === call.target.realm &&
    receipt.target.boot === call.target.boot &&
    receipt.target.epoch === call.target.epoch
  );
}
