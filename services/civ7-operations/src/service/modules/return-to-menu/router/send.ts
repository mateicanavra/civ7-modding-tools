import { Effect } from "effect";
import { sendReturnToMenu } from "../../../model/policy/index.js";
import { module } from "../module.js";

export const send = module.send.effect(function* ({ context, input, errors }) {
  return yield* sendReturnToMenu(context, input).pipe(
    Effect.mapError(() => errors.INTERNAL_SERVER_ERROR())
  );
});
