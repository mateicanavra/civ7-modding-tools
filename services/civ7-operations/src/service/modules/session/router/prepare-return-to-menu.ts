import { prepareReturnToMenu as prepare } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const prepareReturnToMenu = module.prepareReturnToMenu.effect(function* ({
  context,
  input,
}) {
  return yield* prepare(context, input);
});
