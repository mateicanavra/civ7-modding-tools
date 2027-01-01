import { Effect } from "effect";
import { sendBegin as send } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const sendBegin = module.sendBegin.effect(function* ({ context, input, errors }) {
  return yield* send(context, input).pipe(Effect.mapError(() => errors.INTERNAL_SERVER_ERROR()));
});
