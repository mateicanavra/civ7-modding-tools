import { type Civ7Tuner, Civ7TunerFailure, type Civ7TunerFailureOperation } from "@civ7/tuner";
import { civ7Tuner } from "@civ7/tuner/runtime";
import { defineRuntimeProvider } from "@habitat-ai/sdk/runtime/providers";
import { providerFx } from "@habitat-ai/sdk/runtime/providers/effect";
import { Effect, type Scope } from "effect";
import { type LocalSocketCiv7TunerOptions, resolveLocalSocketCiv7TunerConfig } from "./config.js";
import { LocalSocketCiv7TunerSession } from "./session.js";

export type { LocalSocketCiv7TunerOptions } from "./config.js";

/** Select a session per process binding. Only a state query or command opens a socket. */
export function localSocketCiv7TunerProvider(options: LocalSocketCiv7TunerOptions = {}) {
  return defineRuntimeProvider({
    id: "civ7-tuner-local-socket",
    title: "Civilization VII Tuner (local socket)",
    provides: civ7Tuner,
    requires: [],
    build() {
      return providerFx.acquireRelease({
        acquire: Effect.try({
          try: () => new LocalSocketCapability(options),
          catch: (cause) => asFailure(cause, "acquire"),
        }),
        release: LocalSocketCapability.release,
      });
    },
  });
}

/** Acquires one ready local-socket Tuner capability for the surrounding Effect scope. */
export function acquireLocalSocketCiv7Tuner(
  options: LocalSocketCiv7TunerOptions = {}
): Effect.Effect<Civ7Tuner, Civ7TunerFailure, Scope.Scope> {
  const acquire = Effect.tryPromise({
    try: () => LocalSocketCapability.connected(options),
    catch: (cause) => asFailure(cause, "acquire"),
  });

  return Effect.acquireRelease(acquire, LocalSocketCapability.release);
}

class LocalSocketCapability implements Civ7Tuner {
  readonly #session: LocalSocketCiv7TunerSession;

  constructor(options: LocalSocketCiv7TunerOptions) {
    this.#session = new LocalSocketCiv7TunerSession(resolveLocalSocketCiv7TunerConfig(options));
  }

  static async connected(options: LocalSocketCiv7TunerOptions) {
    const tuner = new LocalSocketCapability(options);
    await tuner.#session.connect();
    return tuner;
  }

  static release(tuner: LocalSocketCapability) {
    return Effect.promise(() => tuner.#session.close());
  }

  readonly inspect = () => this.#session.inspect();

  readonly queryStates: Civ7Tuner["queryStates"] = (request) =>
    Effect.tryPromise({
      try: (signal) => this.#session.queryStates(request, signal),
      catch: (cause) => asFailure(cause, "query-states"),
    });

  readonly execute: Civ7Tuner["execute"] = (request) =>
    Effect.tryPromise({
      try: (signal) => this.#session.execute(request, signal),
      catch: (cause) => asFailure(cause, "execute"),
    });

  readonly reset = () =>
    Effect.tryPromise({
      try: () => this.#session.reset(),
      catch: (cause) => asFailure(cause, "reset"),
    });
}

function asFailure(cause: unknown, operation: Civ7TunerFailureOperation): Civ7TunerFailure {
  if (isCiv7TunerFailure(cause)) return cause;
  return new Civ7TunerFailure({
    operation,
    reason: "connection-failed",
    message: failureMessage(cause),
    cause,
  });
}

function isCiv7TunerFailure(cause: unknown): cause is Civ7TunerFailure {
  return (
    typeof cause === "object" &&
    cause !== null &&
    "_tag" in cause &&
    cause._tag === "Civ7TunerFailure"
  );
}

function failureMessage(cause: unknown): string {
  if (cause instanceof Error) return cause.message;
  return String(cause);
}
