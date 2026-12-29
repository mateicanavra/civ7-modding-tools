import { check as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const check = module.check.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
