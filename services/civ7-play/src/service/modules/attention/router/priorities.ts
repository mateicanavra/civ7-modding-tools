import { rank } from "../model/policy/index.js";
import { module } from "../module.js";

export const priorities = module.priorities.effect(function* ({ context, input }) {
  return yield* rank(context.play, input);
});
