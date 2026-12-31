import { Effect } from "effect";
import { module } from "../module.js";
export const cancel = module.cancel.effect(function* ({ context, input, errors }) {
  const receipt = yield* Effect.tryPromise({
    try: () => context.operations.runStatus(context.actor, input, input.condition ?? "cancel"),
    catch: () => errors.INTERNAL_SERVER_ERROR(),
  });
  if (receipt === "expired") return yield* Effect.fail(errors.GONE());
  if (!receipt) return yield* Effect.fail(errors.NOT_FOUND());
  return receipt;
});
