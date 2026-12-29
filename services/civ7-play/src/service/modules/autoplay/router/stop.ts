import { stop as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const stop = module.stop.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
