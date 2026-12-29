import { previewPath as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const previewPath = module.previewPath.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
