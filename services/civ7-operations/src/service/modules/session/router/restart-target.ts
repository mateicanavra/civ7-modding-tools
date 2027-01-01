import { restartTarget as read } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const restartTarget = module.restartTarget.effect(function* ({ context }) {
  return yield* read(context);
});
