import { configure as decide } from "../model/policy/index.js";
import { module } from "../module.js";

export const configure = module.configure.effect(function* ({ context, input }) {
  return yield* decide(context.play, input);
});
