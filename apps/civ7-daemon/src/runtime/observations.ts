import { randomUUID } from "node:crypto";
import type { createController } from "@civ7/controller-link";
import type { LiveEvent, StudioEvent } from "@civ7/local-api";
import type { OperationsAdapters } from "@civ7/operations/client";
import { Context, Effect, Fiber, Tracer } from "effect";

type ReadController = ReturnType<typeof createController>;
type Controller = {
  instance: Pick<ReadController["instance"], "ping">;
  game: Pick<ReadController["game"], "autoplayObserve">;
};

async function gameTarget(
  controller: Controller,
  signal: AbortSignal,
  run: typeof Effect.runPromise
) {
  const identity = await run(controller.instance.ping({ requestId: randomUUID() }), { signal });
  if (
    identity.status !== "matched" ||
    identity.target.realm !== "game" ||
    identity.value.kind !== "observed" ||
    !identity.value.gameActive
  )
    return null;
  const { realm, boot, epoch } = identity.target;
  return { realm, boot, epoch } as const;
}

// The turn action panel can disappear during autoplay, including when Stop is needed.
async function readAutoplay(controller: Controller, signal: AbortSignal, run = Effect.runPromise) {
  const target = await gameTarget(controller, signal, run);
  if (!target || signal.aborted) return null;
  const observed = await run(controller.game.autoplayObserve({ requestId: randomUUID(), target }), {
    signal,
  });
  if (observed.status !== "matched" || observed.value.kind !== "observed") return null;
  return { target, evidence: observed.value.evidence };
}

/** Operation invalidations are passive. Only an explicit live subscription can start polling. */
export function observations(
  identity: OperationsAdapters["identity"] & { studioStart?: true },
  controller: () => Controller,
  shutdown: AbortSignal
) {
  const listeners = new Set<(observedAt: string) => void>();
  function publish({ observedAt }: Parameters<OperationsAdapters["publish"]>[0]) {
    for (const notify of listeners) notify(observedAt);
  }
  async function* events(signal?: AbortSignal): AsyncGenerator<StudioEvent, void, unknown> {
    const done = signal ? AbortSignal.any([signal, shutdown]) : shutdown;
    if (done.aborted) return;
    // A receipt is read from the service, not reconstructed from a queue of events.
    let pending = Promise.withResolvers<string>();
    const notify = (at: string) => pending.resolve(at);
    const stop = () => pending.resolve("");
    listeners.add(notify);
    done.addEventListener("abort", stop, { once: true });
    try {
      yield { type: "hello", ...identity, observedAt: new Date().toISOString() };
      while (!done.aborted) {
        const observedAt = await pending.promise;
        if (done.aborted) return;
        pending = Promise.withResolvers<string>();
        yield { type: "operation", observedAt };
      }
    } finally {
      listeners.delete(notify);
      done.removeEventListener("abort", stop);
    }
  }
  const subscribers = new Set<(event: LiveEvent) => void>();
  let polling: AbortController | undefined;

  function startPolling() {
    polling = new AbortController();
    const { signal } = polling;
    let failureCount = 0;
    let timer: ReturnType<typeof setTimeout>;
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });

    async function poll() {
      let snapshot;
      try {
        snapshot = await readAutoplay(controller(), signal);
      } catch {
        snapshot = null;
      }
      // The last reader may have left and a different group subscribed during I/O.
      if (signal.aborted) return;
      const observedAt = new Date().toISOString();
      failureCount = snapshot ? 0 : failureCount + 1;
      const state: LiveEvent["state"] = snapshot
        ? {
            status: "ok",
            observedTarget: {
              serverInstanceId: identity.serverInstanceId,
              target: snapshot.target,
            },
            turn: snapshot.evidence.turn,
            autoplayActive: snapshot.evidence.isActive,
            autoplayPaused: snapshot.evidence.isPaused,
          }
        : { status: "error", error: "Game observation unavailable." };
      const event: LiveEvent = {
        type: "live-game",
        observedAt,
        state: {
          ...state,
          failureCount,
          updatedAt: observedAt,
          snapshotStatus: "idle",
          bindingStatus: "unbound-runtime",
        },
      };
      for (const notify of subscribers) notify(event);
      timer = setTimeout(poll, 2000);
    }
    void poll();
  }

  function live(signal?: AbortSignal) {
    const cancel = new AbortController();
    const done = AbortSignal.any(
      signal ? [signal, shutdown, cancel.signal] : [shutdown, cancel.signal]
    );
    async function* watch(): AsyncGenerator<LiveEvent, void, unknown> {
      if (done.aborted) return;
      // Coalesce updates for slow readers. A new reader waits for a fresh observation.
      let latest: LiveEvent | undefined;
      let ready = Promise.withResolvers<void>();
      const notify = (event: LiveEvent) => {
        latest = event;
        ready.resolve();
      };
      const stop = () => {
        if (!subscribers.delete(notify)) return;
        ready.resolve();
        if (!subscribers.size) {
          polling?.abort();
          polling = undefined;
        }
      };
      subscribers.add(notify);
      done.addEventListener("abort", stop, { once: true });
      try {
        if (!polling) startPolling();
        while (!done.aborted) {
          await ready.promise;
          if (done.aborted || !latest) return;
          ready = Promise.withResolvers<void>();
          yield latest;
        }
      } finally {
        done.removeEventListener("abort", stop);
        stop();
      }
    }

    // Native generator return queues behind a pending next(). Wake it first.
    const stream = watch();
    const close = stream.return.bind(stream);
    stream.return = (value) => {
      cancel.abort();
      return close(value);
    };
    return stream;
  }
  async function observePlayer() {
    // Capture only tracing before the first await. The shared watch has no request parent.
    const caller = Fiber.getCurrent()?.context;
    const run = caller
      ? Effect.runPromiseWith(Context.pick(Tracer.Tracer, Tracer.ParentSpan)(caller))
      : Effect.runPromise;
    const snapshot = await readAutoplay(controller(), shutdown, run);
    if (!snapshot) return null;
    // Preserve an unassigned observer (-1) so the service can match a prior Start.
    return { playerId: snapshot.evidence.playerId, target: snapshot.target };
  }
  return { events, live, observePlayer, publish };
}
