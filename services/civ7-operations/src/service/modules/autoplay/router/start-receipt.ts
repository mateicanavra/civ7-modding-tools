import { Effect } from "effect";
import { readStartReceipt } from "../../../model/policy/index.js";
import { module } from "../module.js";
export const startReceipt = module.startReceipt.effect(function* ({ context, input, errors }) {
  return yield* Effect.tryPromise({
    try: () => readStartReceipt(context.operations, context.actor, input.requestId),
    catch: () => errors.INTERNAL_SERVER_ERROR(),
  });
});
