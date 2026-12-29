import { start as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const start = module.start.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
