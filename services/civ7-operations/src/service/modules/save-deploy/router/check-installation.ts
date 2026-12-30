import { Effect } from "effect";
import { module } from "../module.js";

export const checkInstallation = module.checkInstallation.effect(function* ({ context, input }) {
  return yield* Effect.promise(() => context.operations.checkInstallation(input));
});
