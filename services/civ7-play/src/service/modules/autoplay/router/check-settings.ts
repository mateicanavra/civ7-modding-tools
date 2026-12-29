import { checkSettings as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const checkSettings = module.checkSettings.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
