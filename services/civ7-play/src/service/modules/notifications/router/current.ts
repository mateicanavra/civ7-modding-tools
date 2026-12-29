import { readNotifications } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const current = module.current.effect(function* ({ context, input }) {
  return yield* readNotifications(context.play, input);
});
