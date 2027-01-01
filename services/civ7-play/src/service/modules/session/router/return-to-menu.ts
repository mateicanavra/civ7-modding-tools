import { returnToMenu as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const returnToMenu = module.returnToMenu.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
