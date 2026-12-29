import { readUnit } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const ready = module.ready.effect(function* ({ context, input }) {
  return yield* readUnit(context.play, input);
});
