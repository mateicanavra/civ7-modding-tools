import { Effect } from "effect";
import { keyOf, type Snapshot } from "../entities/index.js";
import type { Ownership, Reservation } from "./ownership.js";

// Recovery is allowed even when the account is busy. Only the winner may
// inspect native state, and only after a second lookup under the writer.
export function withAction<A extends object, E>(
  owner: Ownership,
  initial: Snapshot,
  recover: () => Effect.Effect<A | "conflict" | null, E>,
  refuse: (reason: string) => A,
  perform: (writer: Reservation) => Effect.Effect<A, E>,
  terminal: () => Snapshot
) {
  const prior = () =>
    Effect.map(recover(), (value) => (value === "conflict" ? refuse("request-conflict") : value));
  return Effect.gen(function* () {
    const ticket = owner.ticket();
    const existing = yield* prior();
    if (existing) return existing;
    const writer = yield* Effect.promise(() => owner.claim(keyOf(initial), ticket));
    if (typeof writer === "string")
      return (
        (yield* prior()) ??
        refuse(writer === "ownership" ? "active-operation-conflict" : "unavailable")
      );
    return yield* Effect.gen(function* () {
      return (yield* prior()) ?? (yield* perform(writer));
    }).pipe(
      Effect.ensuring(
        Effect.promise(() =>
          writer.entry ? owner.finish(writer, terminal()) : owner.abandon(writer)
        )
      )
    );
  }).pipe(Effect.uninterruptible);
}
