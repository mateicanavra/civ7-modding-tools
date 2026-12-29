import { visibility as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const visibility = module.visibility.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
