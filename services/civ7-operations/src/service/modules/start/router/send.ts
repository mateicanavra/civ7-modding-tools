import { Effect } from "effect";
import { sendStart } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const send = module.send.effect(function* ({ context, input, errors }) {
  return yield* sendStart(context, input).pipe(
    Effect.mapError(() => errors.INTERNAL_SERVER_ERROR())
  );
});
