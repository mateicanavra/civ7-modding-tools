import { Effect } from "effect";
import { module } from "../module.js";
export const diagnostics = module.diagnostics.effect(function* ({ context, input }) {
  return yield* Effect.promise(() =>
    context.operations.diagnostics(context.actor, input.diagnosticsId)
  );
});
