import { restart as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const restart = module.restart.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
