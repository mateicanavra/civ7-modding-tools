import { prepareBegin as prepare } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const prepareBegin = module.prepareBegin.effect(function* ({ context, input }) {
  return yield* prepare(context, input);
});
