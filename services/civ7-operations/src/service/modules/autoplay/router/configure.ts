import { Effect } from "effect";
import { autoplay } from "../../../model/policy/index.js";
import { module } from "../module.js";
export const configure = module.configure.effect(function* ({ context, input, errors }) {
  return yield* autoplay(context, "configure", input).pipe(
    Effect.mapError(() => errors.INTERNAL_SERVER_ERROR())
  );
});
