import { grid as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const grid = module.grid.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
