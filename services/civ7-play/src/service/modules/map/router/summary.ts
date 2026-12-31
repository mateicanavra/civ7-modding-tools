import { summary as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const summary = module.summary.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
