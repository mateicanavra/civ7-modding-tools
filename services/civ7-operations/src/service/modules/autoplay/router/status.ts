import { autoplayStatus } from "../../../model/policy/index.js";
import { module } from "../module.js";
export const status = module.status.effect(function* ({ context, input }) {
  return yield* autoplayStatus(context, input);
});
