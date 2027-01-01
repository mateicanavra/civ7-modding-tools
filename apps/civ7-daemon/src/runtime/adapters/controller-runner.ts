import { Context, Effect, Fiber, Tracer } from "effect";

/** Keep the sampled parent trace when a write outlives admission, without inheriting request cancellation. */
export function controllerRunner(): typeof Effect.runPromise {
  const caller = Fiber.getCurrent()?.context;
  return caller && Context.getOrUndefined(caller, Tracer.ParentSpan)?.sampled
    ? Effect.runPromiseWith(Context.pick(Tracer.Tracer, Tracer.ParentSpan)(caller))
    : Effect.runPromise;
}
