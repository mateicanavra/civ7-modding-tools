import { Effect } from "effect";
import { autoplay } from "../../../model/policy/index.js";
import { module } from "../module.js";
export const start = module.start.effect(function* ({ context, input, errors }) {
  return yield* autoplay(context, "start", input).pipe(
    Effect.mapError(() => errors.INTERNAL_SERVER_ERROR())
  );
});
