import { Effect } from "effect";
import { Check } from "typebox/value";
import type { Context } from "../../base.js";
import { type AutoplayOutcome, ObservedTarget, type StartInput } from "../dto/index.js";
import { decode, type Snapshot } from "../entities/index.js";
import { operationEvidence } from "./autoplay-evidence.js";
import type { Reservation } from "./ownership.js";
import { startHistory, uncertain } from "./start-history.js";

type Mutation = "start" | "configure" | "stop";
type Scope = {
  actor: string;
  operations: Context["provided"]["operations"];
  play: Context["deps"]["play"];
};
type AutoplayRecord = Extract<Snapshot, { kind: "autoplay" }>;
type History = Awaited<ReturnType<typeof startHistory>>;

function refused(requestId: string, reason: string): AutoplayOutcome {
  return {
    requestId,
    status: "refused",
    reason,
    dispatch: "not-dispatched",
    configuration: "unchanged",
    noRepeat: false,
    next: reason === "permission-denied" ? "check-permissions" : "refresh",
  };
}

async function currentPlayer({ operations, actor }: Scope, { prior }: History) {
  const { host } = operations;
  const live = await host.playContext(actor);
  if (
    !live ||
    !Check(ObservedTarget, {
      serverInstanceId: host.identity.serverInstanceId,
      target: live.target,
    })
  )
    return null;
  const { realm, boot, epoch } = live.target;
  if (realm !== "game" || boot.length > 128 || !Number.isSafeInteger(epoch) || epoch < 1)
    return null;
  // A player observing autoplay may be unassigned. Only this actor's prior
  // start on this document can supply a controlling player instead.
  const playerId =
    prior && prior.realm === realm && prior.boot === boot ? prior.playerId : live.playerId;
  if (!Number.isInteger(playerId) || playerId < 0 || playerId > 1024) return null;
  const permissions = live.permissions.filter((p) => p === "read" || p === "autoplay");
  return { actor, playerId, target: { realm, boot, epoch } as const, permissions };
}

function submittedSettings(action: Mutation, input: StartInput) {
  const { requestId, observeAsPlayer, returnAsPlayer, turns, pause } = input;
  return {
    requestId,
    ...(observeAsPlayer !== undefined && { observeAsPlayer }),
    ...(returnAsPlayer !== undefined && { returnAsPlayer }),
    ...(action !== "stop" && turns !== undefined && { turns }),
    ...(action !== "stop" && pause !== undefined && { pause }),
  };
}

async function recover({ operations, actor }: Scope, record: AutoplayRecord) {
  const { requestId, action } = record.receipt;
  const stored = await operations.host.records.read({ kind: "autoplay", requestId });
  if (stored === null) return undefined;
  if (stored.key.kind !== "autoplay" || stored.key.requestId !== requestId)
    throw new Error("Mismatched operation key");
  const { snapshot } = decode(stored);
  if (
    snapshot.kind !== "autoplay" ||
    snapshot.receipt.requestId !== requestId ||
    snapshot.receipt.action !== action ||
    snapshot.actor !== actor ||
    snapshot.target.game !== record.target.game ||
    snapshot.fingerprint !== record.fingerprint
  )
    return refused(requestId, "request-conflict");
  return snapshot.receipt.outcome ?? uncertain(requestId);
}

function underClaim(
  context: Scope,
  writer: Reservation,
  action: Mutation,
  input: StartInput,
  record: AutoplayRecord
) {
  const { host, owner } = context.operations;
  const { requestId, expectedTarget, newDecisionAfter } = input;
  let outcome = uncertain(requestId);
  return Effect.gen(function* () {
    const previous = yield* Effect.tryPromise(() => recover(context, record));
    if (previous) return previous;
    const history = yield* Effect.tryPromise(() => startHistory(host, context.actor));
    // Only this phase can dispatch. Read failures must remain record errors so
    // callers retain the pending request ID for reconciliation.
    return yield* Effect.gen(function* () {
      const { review, latest, otherActorEffect } = history;
      if (action === "start" && otherActorEffect)
        return refused(requestId, "active-operation-conflict");

      if (expectedTarget && expectedTarget.serverInstanceId !== host.identity.serverInstanceId)
        return refused(requestId, "target-changed");
      // Unbound callers can inspect a pending review even when the game is offline.
      const checked = expectedTarget
        ? yield* Effect.tryPromise(() => currentPlayer(context, history))
        : null;
      if (
        expectedTarget &&
        (!checked ||
          checked.target.realm !== expectedTarget.target.realm ||
          checked.target.boot !== expectedTarget.target.boot ||
          checked.target.epoch !== expectedTarget.target.epoch)
      )
        return refused(requestId, "target-changed");
      if (
        action === "start" &&
        (newDecisionAfter?.requestId !== review?.decisionAfter.requestId ||
          newDecisionAfter?.revision !== review?.decisionAfter.revision)
      ) {
        return {
          ...refused(requestId, "prior-start-review-required"),
          status: "guarded" as const,
          noRepeat: true,
          next: "reconcile" as const,
          ...review,
        };
      }

      const invocation =
        checked ?? (yield* Effect.tryPromise(() => currentPlayer(context, history)));
      if (!invocation) return refused(requestId, "unavailable");
      if (!invocation.permissions.includes("read") || !invocation.permissions.includes("autoplay"))
        return refused(requestId, "permission-denied");
      const bound = context.play.withInvocation({ invocation });
      const settings = submittedSettings(action, input);
      const decision = yield* bound.autoplay.checkSettings({ action, settings });
      if (decision.status === "permission-denied") return refused(requestId, "permission-denied");
      if (decision.status === "invalid-settings") return refused(requestId, "request-validation");
      if (decision.status !== "valid") return refused(requestId, "unavailable");

      if (action === "start")
        record.start = {
          realm: invocation.target.realm,
          playerId: invocation.playerId,
          boot: invocation.target.boot,
          ...(latest && { previous: latest.outcome.requestId }),
        };
      yield* Effect.tryPromise(() => owner.admit(writer, record));
      const result = yield* bound.autoplay[action](settings);
      outcome = operationEvidence(requestId, result);
      return outcome;
    }).pipe(
      Effect.catchCause(() =>
        Effect.succeed(writer.entry ? outcome : refused(requestId, "unavailable"))
      )
    );
  }).pipe(
    Effect.ensuring(
      Effect.promise(() =>
        writer.entry
          ? owner.finish(writer, {
              ...record,
              receipt: {
                requestId,
                action,
                outcome,
                status: outcome.status === "uncertain" ? "uncertain" : "settled",
              },
            })
          : owner.release(writer)
      )
    )
  );
}

export function autoplayStatus(context: Scope, { requestId }: StartInput) {
  const {
    operations: { host },
    actor,
  } = context;
  return Effect.gen(function* () {
    const history = yield* Effect.tryPromise(() => startHistory(host, actor));
    const invocation = yield* Effect.tryPromise(() => currentPlayer(context, history));
    if (!invocation) return refused(requestId, "unavailable");
    if (!invocation.permissions.includes("read")) return refused(requestId, "permission-denied");
    const bound = context.play.withInvocation({ invocation });
    return operationEvidence(requestId, yield* bound.autoplay.status({ requestId }));
  }).pipe(Effect.catchCause(() => Effect.succeed(refused(requestId, "unavailable"))));
}

export function autoplay(context: Scope, action: Mutation, input: StartInput) {
  const { operations, actor } = context;
  const { host, owner } = operations;
  const { requestId } = input;

  // Snapshot the submitted identity before the first await. Review and
  // observation belong in the fingerprint but never in gameplay settings.
  const submitted = structuredClone(input);
  const key = { kind: "autoplay", requestId } as const;
  const record: AutoplayRecord = {
    ...operations.metadata(actor, { action, input: submitted }),
    version: 1,
    target: { game: host.target.game },
    kind: "autoplay",
    receipt: { requestId, action, status: "running" },
  };
  return Effect.gen(function* () {
    const ticket = owner.ticket();
    const previous = yield* Effect.tryPromise(() => recover(context, record));
    if (previous) return previous;
    const writer =
      typeof ticket === "string"
        ? ticket
        : owner.ticket() !== ticket
          ? "ownership"
          : yield* Effect.promise(() => owner.claim(key));
    if (typeof writer === "string") {
      // A concurrent winner may have admitted this ID during the first read.
      return (
        (yield* Effect.tryPromise(() => recover(context, record))) ??
        refused(requestId, writer === "ownership" ? "active-operation-conflict" : "unavailable")
      );
    }
    return yield* underClaim(context, writer, action, submitted, record);
  }).pipe(Effect.uninterruptible);
}
