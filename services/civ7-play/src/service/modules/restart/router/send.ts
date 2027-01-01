import { send as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const send = module.send.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
