import { Effect } from "effect";
import { Check } from "typebox/value";
import type { Context } from "../../base.js";
import {
  type BeginInput,
  type BeginRequest,
  GameOutcome,
  GameTarget,
  type RestartRequest,
} from "../dto/index.js";
import type { Snapshot } from "../entities/index.js";
import { withAction } from "./action.js";

type Scope = {
  actor: string;
  operations: Context["deps"]["operations"];
  play: Context["deps"]["play"];
};
type Attempt = Extract<Snapshot, { kind: "restart" | "begin" }>;
type Input = RestartRequest | BeginRequest;

function refused(requestId: string, reason: string): GameOutcome {
  return { requestId, dispatch: "not-dispatched", reason };
}

function unknown(requestId: string): GameOutcome {
  return { requestId, dispatch: "indeterminate", reason: "dispatch-unverified" };
}

function observe({ actor, operations: { host } }: Scope, begin?: BeginInput) {
  return Effect.tryPromise(async () => {
    const live = await host.playContext(
      actor,
      begin ? { action: "begin", requestId: begin.requestId } : undefined
    );
    if (
      !live ||
      !live.permissions.includes("read") ||
      !Number.isInteger(live.playerId) ||
      live.playerId < 0 ||
      live.playerId > 1024
    )
      return null;
    const target = { serverInstanceId: host.identity.serverInstanceId, target: live.target };
    if (!Check(GameTarget, target)) return null;
    return {
      target,
      playerId: live.playerId,
      allowed: live.permissions.includes(begin ? "begin" : "restart"),
    };
  }).pipe(Effect.catch(() => Effect.succeed(null)));
}

export function restartTarget(context: Scope) {
  return Effect.map(observe(context), (live) => live?.target ?? null);
}

export function prepareBegin(context: Scope, input: BeginInput) {
  const { requestId } = input;
  return Effect.map(observe(context, { requestId }), (live) =>
    live?.allowed ? { requestId, action: "begin" as const, expectedTarget: live.target } : null
  );
}

function attempt({ actor, operations }: Scope, input: Input, kind: Attempt["kind"]): Attempt {
  return {
    ...operations.metadata(actor, input),
    target: { game: operations.host.target.game },
    kind,
    receipt: { requestId: input.requestId, status: "running" },
  };
}

function recover({ operations: { owner } }: Scope, initial: Attempt) {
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
export function sendBegin(context: Scope, input: BeginRequest) {
  return send(context, input, "begin");
}
export function sendRestart(context: Scope, input: RestartRequest) {
  return send(context, input, "restart");
}
function send(context: Scope, submitted: Input, kind: Attempt["kind"]) {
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
        const live = yield* observe(context, kind === "begin" ? { requestId } : undefined);
        if (!live) return refused(requestId, "unavailable");
        const { target } = expectedTarget;
        if (live.target.target.boot !== target.boot || live.target.target.epoch !== target.epoch)
          return refused(requestId, "target-changed");
        if (!live.allowed) return refused(requestId, "permission-denied");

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
          const result = yield* play[kind].send({ requestId });
          const evidence = { requestId, reason: result.reason, dispatch: result.dispatch };
          if (result.requestId === requestId && Check(GameOutcome, evidence)) outcome = evidence;
          return outcome;
        }).pipe(Effect.catchCause(() => Effect.succeed(outcome)));
      }),
    () => ({
      ...initial,
      receipt: {
        requestId,
        status: outcome.dispatch === "indeterminate" ? "uncertain" : "settled",
        outcome,
      },
    })
  );
}
