import { begin as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const begin = module.begin.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
