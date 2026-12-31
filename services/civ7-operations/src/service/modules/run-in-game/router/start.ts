import { Effect } from "effect";
import { module } from "../module.js";
export const start = module.start.effect(function* ({ context, input, errors }) {
  const { requestId } = input;
  const result = yield* Effect.tryPromise({
    try: () => context.operations.startRun(context.actor, input),
    catch: () => errors.INTERNAL_SERVER_ERROR(),
  }).pipe(Effect.uninterruptible);
  if (typeof result !== "string") return result;
  const data = {
    requestId,
    beforeWrite: true as const,
    safeFailureCategory: result,
    recoveryActions: [],
  };
  if (result === "request-validation") return yield* Effect.fail(errors.BAD_REQUEST({ data }));
  if (result === "ownership") return yield* Effect.fail(errors.CONFLICT({ data }));
  return yield* Effect.fail(errors.SERVICE_UNAVAILABLE({ data }));
});
