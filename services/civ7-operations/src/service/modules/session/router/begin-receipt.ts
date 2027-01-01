import { Effect } from "effect";
import { beginReceipt as read } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const beginReceipt = module.beginReceipt.effect(function* ({ context, input, errors }) {
  return yield* read(context, input).pipe(Effect.mapError(() => errors.INTERNAL_SERVER_ERROR()));
});
