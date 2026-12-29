import { Effect } from "effect";
import { Value } from "typebox/value";
import { available, correlated, type Player } from "../../../../model/policy/index.js";
import { type CheckInput, type Outcome, type RequestInput, Snapshot } from "../dto/index.js";

function result(
  requestId: string,
  status: Outcome["status"],
  reason: string,
  evidence: Partial<Outcome> = {}
): Outcome {
  return {
    requestId,
    status,
    reason,
    available: false,
    dispatch: "not-dispatched",
    noRepeat: false,
    next: "refresh",
    ...evidence,
  };
}

/** A read cannot advance the turn, even if the player could end it. */
export function check(play: Player, { requestId }: CheckInput) {
  return Effect.gen(function* () {
    if (!play.allows("read")) {
      return result(requestId, "refused", "permission-denied", { next: "check-permissions" });
    }
    const call = play.observe(requestId);
    const read = yield* play.game.turnObserve(call);
    if (
      !correlated(call, read) ||
      read.value.kind !== "observed" ||
      !Value.Check(Snapshot, read.value.evidence)
    ) {
      return result(requestId, "failed", "unavailable", { next: "inspect-target" });
    }
    const before = read.value.evidence;
    if (before.playerId !== play.playerId) {
      return result(requestId, "refused", "player-or-turn-unavailable", { next: "inspect-target" });
    }
    if (before.hasSentTurnComplete === true) {
      return result(requestId, "guarded", "turn-complete-sent", {
        before,
        noRepeat: true,
        next: "reconcile",
      });
    }
    if (!available(before)) {
      return result(requestId, "refused", "cannot-end-turn", { before });
    }
    return result(requestId, "confirmed", "available", { before, available: true });
  });
}

export function request(play: Player, { requestId, expectedTurn }: RequestInput) {
  return Effect.gen(function* () {
    if (!play.allows("turn")) {
      return result(requestId, "refused", "permission-denied", { next: "check-permissions" });
    }
    const turnSend = play.game.turnSend;
    if (!turnSend) return result(requestId, "refused", "unsupported");
    const checked = yield* check(play, { requestId });
    const before = checked.before;
    if (!checked.available || !before) return checked;
    if (expectedTurn !== undefined && before.turn !== expectedTurn) {
      return result(requestId, "refused", "stale-turn", { before });
    }

    const call = play.observe(requestId);
    const send = yield* Effect.uninterruptible(turnSend({ ...call, expected: before }));
    if (
      send.status === "refused" ||
      send.status === "unavailable" ||
      (correlated(call, send) && (send.value.kind === "refused" || send.value.kind === "replaced"))
    ) {
      return result(requestId, "refused", "not-sent", { before });
    }
    if (
      !correlated(call, send) ||
      send.value.kind !== "dispatched" ||
      send.value.applied.length !== 1 ||
      send.value.applied[0]?.field !== "endTurn"
    ) {
      return result(requestId, "uncertain", "dispatch-unknown", {
        before,
        dispatch: "indeterminate",
        noRepeat: true,
        next: "reconcile",
      });
    }
    const sent = { before, dispatch: "sent", noRepeat: true, next: "reconcile" } as const;
    const observed = yield* play.game.turnObserve(call);
    if (
      !correlated(call, observed) ||
      observed.value.kind !== "observed" ||
      !Value.Check(Snapshot, observed.value.evidence) ||
      observed.value.evidence.playerId !== before.playerId ||
      observed.value.evidence.turn < before.turn
    ) {
      return result(requestId, "uncertain", "missing-postcondition", sent);
    }
    const after = observed.value.evidence;
    if (after.turn > before.turn) {
      return result(requestId, "confirmed", "turn-advanced", { before, after, dispatch: "sent" });
    }
    if (after.hasSentTurnComplete === true) {
      return result(requestId, "guarded", "turn-complete-sent", { ...sent, after });
    }
    return result(
      requestId,
      "uncertain",
      after.hasSentTurnComplete === false ? "no-state-change" : "missing-postcondition",
      { ...sent, after }
    );
  });
}
