import { Effect } from "effect";
import { returnToMenuReceipt as read } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const returnToMenuReceipt = module.returnToMenuReceipt.effect(function* ({
  context,
  input,
  errors,
}) {
  return yield* read(context, input).pipe(Effect.mapError(() => errors.INTERNAL_SERVER_ERROR()));
});
