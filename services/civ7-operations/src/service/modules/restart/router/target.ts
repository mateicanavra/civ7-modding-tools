import { restartTarget } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const target = module.target.effect(function* ({ context }) {
  return yield* restartTarget(context);
});
