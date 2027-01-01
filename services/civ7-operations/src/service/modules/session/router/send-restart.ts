import { Effect } from "effect";
import { sendRestart as send } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const sendRestart = module.sendRestart.effect(function* ({ context, input, errors }) {
  return yield* send(context, input).pipe(Effect.mapError(() => errors.INTERNAL_SERVER_ERROR()));
});
