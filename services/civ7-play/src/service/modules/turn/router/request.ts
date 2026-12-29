import { request as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const request = module.request.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
