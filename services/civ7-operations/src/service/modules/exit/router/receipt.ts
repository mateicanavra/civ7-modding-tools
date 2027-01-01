import { Effect } from "effect";
import { exitReceipt } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const receipt = module.receipt.effect(function* ({ context, input, errors }) {
  return yield* exitReceipt(context, input).pipe(
    Effect.mapError(() => errors.INTERNAL_SERVER_ERROR())
  );
});
