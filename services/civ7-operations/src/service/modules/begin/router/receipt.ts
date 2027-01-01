import { Effect } from "effect";
import { beginReceipt } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const receipt = module.receipt.effect(function* ({ context, input, errors }) {
  return yield* beginReceipt(context, input).pipe(
    Effect.mapError(() => errors.INTERNAL_SERVER_ERROR())
  );
});
