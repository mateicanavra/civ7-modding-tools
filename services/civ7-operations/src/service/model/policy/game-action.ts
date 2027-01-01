import { Effect } from "effect";
import { Check } from "typebox/value";
import type { Context } from "../../base.js";
import {
  type BeginRequest,
  ExitRequest,
  type GameActionInput,
  GameOutcome,
  GameTarget,
  type RestartRequest,
  ReturnToMenuRequest,
} from "../dto/index.js";
import type { Snapshot } from "../entities/index.js";
import { withAction } from "./action.js";

type ActionScope = {
  actor: string;
  operations: Context["deps"]["operations"];
};
type Scope = ActionScope & { play: Context["deps"]["play"] };
type SessionAction = "restart" | "begin" | "returnToMenu";
type Attempt = Extract<Snapshot, { kind: SessionAction | "exit" }>;
type Input = RestartRequest | BeginRequest | ReturnToMenuRequest;

function refused(requestId: string, reason: string): GameOutcome {
  return { requestId, dispatch: "not-dispatched", reason };
}

function unknown(requestId: string): GameOutcome {
  return { requestId, dispatch: "indeterminate", reason: "dispatch-unverified" };
}

function observe(
  { operations: { host } }: Scope,
  action?: { action: "begin" | "returnToMenu"; requestId: string }
) {
  return Effect.tryPromise(async () => {
    const live = await host.observePlayer(action);
    if (!live || !Number.isInteger(live.playerId) || live.playerId < 0 || live.playerId > 1024)
      return null;
    const target = { serverInstanceId: host.identity.serverInstanceId, target: live.target };
    if (!Check(GameTarget, target)) return null;
    return {
      target,
      playerId: live.playerId,
      turn: live.turn,
    };
  }).pipe(Effect.catch(() => Effect.succeed(null)));
}

export function restartTarget(context: Scope) {
  if (!context.operations.allowsPlay(context.actor, "read")) return Effect.succeed(null);
  return Effect.map(observe(context), (live) => live?.target ?? null);
}

export function prepareBegin(context: Scope, input: GameActionInput) {
  const { requestId } = input;
  if (!context.operations.allowsPlay(context.actor, "begin")) return Effect.succeed(null);
  return Effect.map(observe(context, { action: "begin", requestId }), (live) =>
    live ? { requestId, action: "begin" as const, expectedTarget: live.target } : null
  );
}

export function prepareReturnToMenu(context: Scope, { requestId }: GameActionInput) {
  if (!context.operations.allowsPlay(context.actor, "returnToMenu")) return Effect.succeed(null);
  return Effect.map(observe(context, { action: "returnToMenu", requestId }), (live) => {
    if (!live) return null;
    const prepared = {
      requestId,
      action: "returnToMenu",
      expectedTarget: { ...live.target, playerId: live.playerId, turn: live.turn },
    };
    if (!Check(ReturnToMenuRequest, prepared)) return null;
    context.operations.reviewReturnToMenu(context.actor, prepared);
    return prepared;
  });
}

function attempt(
  { actor, operations }: ActionScope,
  input: Input | ExitRequest,
  kind: Attempt["kind"]
): Attempt {
  return {
    ...operations.metadata(actor, input),
    target: { game: operations.host.target.game },
    kind,
    receipt: { requestId: input.requestId, status: "running" },
  };
}

function recover({ operations: { owner } }: ActionScope, initial: Attempt) {
  return Effect.tryPromise(async () => {
    const prior = await owner.recoverAction(initial);
    if (!prior || prior === "conflict") return prior;
    if (prior.kind !== initial.kind) return "conflict" as const;
    const { receipt } = prior;
    return receipt.outcome ?? unknown(receipt.requestId);
  });
}

export function restartReceipt(context: Scope, input: RestartRequest) {
  return Effect.map(recover(context, attempt(context, input, "restart")), (prior) =>
    prior === "conflict" ? null : prior
  );
}

export function beginReceipt(context: Scope, input: BeginRequest) {
  return Effect.map(recover(context, attempt(context, input, "begin")), (prior) =>
    prior === "conflict" ? null : prior
  );
}
export function returnToMenuReceipt(context: Scope, input: ReturnToMenuRequest) {
  return Effect.map(recover(context, attempt(context, input, "returnToMenu")), (prior) =>
    prior === "conflict" ? null : prior
  );
}
export function sendReturnToMenu(context: Scope, input: ReturnToMenuRequest) {
  return send(context, input, "returnToMenu");
}
export function sendBegin(context: Scope, input: BeginRequest) {
  return send(context, input, "begin");
}
export function sendRestart(context: Scope, input: RestartRequest) {
  return send(context, input, "restart");
}
function send(context: Scope, submitted: Input, kind: SessionAction) {
  const input = structuredClone(submitted);
  const initial = attempt(context, input, kind);
  const {
    actor,
    operations: { owner, host },
  } = context;
  const { requestId, expectedTarget } = input;
  let outcome = unknown(requestId);
  return withAction(
    owner,
    initial,
    () => recover(context, initial),
    (reason) => refused(requestId, reason),
    (writer) =>
      Effect.gen(function* () {
        if (host.identity.serverInstanceId !== expectedTarget.serverInstanceId)
          return refused(requestId, "target-changed");
        if (!context.operations.allowsPlay(actor, kind))
          return refused(requestId, "permission-denied");
        if (
          kind === "returnToMenu" &&
          !context.operations.takeReturnToMenuReview(actor, initial.fingerprint)
        )
          return refused(requestId, "preparation-required");
        const live = yield* observe(
          context,
          kind === "restart" ? undefined : { action: kind, requestId }
        );
        if (!live) return refused(requestId, "unavailable");
        const { target } = expectedTarget;
        if (live.target.target.boot !== target.boot || live.target.target.epoch !== target.epoch)
          return refused(requestId, "target-changed");
        // The user reviewed a particular participant and turn. Never substitute
        // the current player or newer progress on the same game document.
        if (
          kind === "returnToMenu" &&
          (!("turn" in expectedTarget) ||
            live.playerId !== expectedTarget.playerId ||
            live.turn !== expectedTarget.turn)
        )
          return refused(requestId, "target-changed");

        // Persist possible dispatch first. After this boundary no missing reply,
        // process replacement or failed final write grants another send.
        yield* Effect.tryPromise(() => owner.admit(writer, initial));
        return yield* Effect.gen(function* () {
          const play = context.play.withInvocation({
            invocation: {
              actor,
              playerId: live.playerId,
              target,
              permissions: ["read", kind],
            },
          });
          const result = yield* kind === "returnToMenu"
            ? play.session.returnToMenu({ requestId, expectedTurn: live.turn! })
            : play.session[kind]({ requestId });
          const evidence = { requestId, reason: result.reason, dispatch: result.dispatch };
          if (result.requestId === requestId && Check(GameOutcome, evidence)) outcome = evidence;
          return outcome;
        }).pipe(Effect.catchCause(() => Effect.succeed(outcome)));
      }),
    () => settled(initial, outcome)
  );
}

function settled(initial: Attempt, outcome: GameOutcome): Attempt {
  return {
    ...initial,
    receipt: {
      requestId: initial.receipt.requestId,
      status: outcome.dispatch === "indeterminate" ? "uncertain" : "settled",
      outcome,
    },
  };
}

// A shell identity is not evidence that the foreground menu permits Exit.
export function prepareExit({ actor, operations }: ActionScope, { requestId }: GameActionInput) {
  const { exitToDesktop, identity } = operations.host;
  if (!operations.allowsExit(actor) || !exitToDesktop) return Effect.succeed(null);
  return Effect.tryPromise(async () => {
    const target = await exitToDesktop.observeShell(requestId);
    const input = {
      action: "exit" as const,
      requestId,
      expectedTarget: { serverInstanceId: identity.serverInstanceId, target },
    };
    return Check(ExitRequest, input) ? input : null;
  }).pipe(Effect.catch(() => Effect.succeed(null)));
}

export function exitReceipt(context: ActionScope, input: ExitRequest) {
  return Effect.map(recover(context, attempt(context, input, "exit")), (prior) =>
    prior === "conflict" ? null : prior
  );
}

export function sendExit(context: ActionScope, submitted: ExitRequest) {
  const { actor, operations } = context;
  const { owner, host } = operations;
  const input = structuredClone(submitted);
  const initial = attempt(context, input, "exit");
  const { requestId, expectedTarget } = input;
  let outcome = unknown(requestId);
  return withAction(
    owner,
    initial,
    () => recover(context, initial),
    (reason) => refused(requestId, reason),
    (writer) =>
      Effect.gen(function* () {
        if (!operations.allowsExit(actor)) return refused(requestId, "permission-denied");
        if (host.identity.serverInstanceId !== expectedTarget.serverInstanceId)
          return refused(requestId, "target-changed");
        const desktop = host.exitToDesktop;
        if (!desktop) return refused(requestId, "unavailable");
        // The Controller checks this exact document and menu at the native call.
        // Persist first: a disconnect may be the last thing the caller sees.
        yield* Effect.tryPromise(() => owner.admit(writer, initial));
        const dispatch = yield* Effect.tryPromise(() =>
          desktop.request(requestId, expectedTarget.target)
        ).pipe(Effect.catchCause(() => Effect.succeed("indeterminate" as const)));
        if (dispatch === "sent") outcome = { requestId, dispatch, reason: "exit-requested" };
        if (dispatch === "not-dispatched") outcome = refused(requestId, "exit-unavailable");
        return outcome;
      }),
    () => settled(initial, outcome)
  );
}
