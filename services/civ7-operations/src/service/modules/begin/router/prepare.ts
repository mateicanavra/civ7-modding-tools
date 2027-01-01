import { prepareBegin } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const prepare = module.prepare.effect(function* ({ context, input }) {
  return yield* prepareBegin(context, input);
});
