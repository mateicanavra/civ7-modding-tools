import { Effect } from "effect";
import { module } from "../module.js";
export const start = module.start.effect(function* ({ context, input, errors }) {
  const requestId = crypto.randomUUID();
  const result = yield* Effect.promise(() =>
    context.operations.startRun(context.actor, requestId, input)
  ).pipe(Effect.uninterruptible);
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
