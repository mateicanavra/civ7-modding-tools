import { Effect } from "effect";
import { sendReturnToMenu as send } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const sendReturnToMenu = module.sendReturnToMenu.effect(function* ({
  context,
  input,
  errors,
}) {
  return yield* send(context, input).pipe(Effect.mapError(() => errors.INTERNAL_SERVER_ERROR()));
});
