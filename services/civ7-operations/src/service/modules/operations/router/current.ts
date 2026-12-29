import { Effect } from "effect";
import { module } from "../module.js";
export const current = module.current.effect(function* ({ context, errors }) {
  return yield* Effect.tryPromise({
    try: () => context.operations.current(context.actor),
    catch: () => errors.INTERNAL_SERVER_ERROR(),
  });
});
