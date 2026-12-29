import { Effect } from "effect";
import { autoplay } from "../../../model/policy/index.js";
import { module } from "../module.js";
export const stop = module.stop.effect(function* ({ context, input, errors }) {
  return yield* autoplay(context, "stop", input).pipe(
    Effect.mapError(() => errors.INTERNAL_SERVER_ERROR())
  );
});
