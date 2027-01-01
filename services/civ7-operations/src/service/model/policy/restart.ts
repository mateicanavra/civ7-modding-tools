import { Effect } from "effect";
import { Check } from "typebox/value";
import type { Context } from "../../base.js";
import { RestartOutcome, type RestartRequest, RestartTarget } from "../dto/index.js";
import type { Snapshot } from "../entities/index.js";
import { withAction } from "./action.js";

type Scope = {
  actor: string;
  operations: Context["deps"]["operations"];
  play: Context["deps"]["play"];
};
type Attempt = Extract<Snapshot, { kind: "restart" }>;

function refused(requestId: string, reason: string): RestartOutcome {
  return { requestId, dispatch: "not-dispatched", reason };
}

function unknown(requestId: string): RestartOutcome {
  return { requestId, dispatch: "indeterminate", reason: "dispatch-unverified" };
}

function observe({ actor, operations: { host } }: Scope) {
  return Effect.tryPromise(async () => {
    const live = await host.playContext(actor);
    if (
      !live ||
      !live.permissions.includes("read") ||
      !Number.isInteger(live.playerId) ||
      live.playerId < 0 ||
      live.playerId > 1024
    )
      return null;
    const target = { serverInstanceId: host.identity.serverInstanceId, target: live.target };
    if (!Check(RestartTarget, target)) return null;
    return { target, playerId: live.playerId, allowed: live.permissions.includes("restart") };
  }).pipe(Effect.catch(() => Effect.succeed(null)));
}

export function restartTarget(context: Scope) {
  return Effect.map(observe(context), (live) => live?.target ?? null);
}

function attempt({ actor, operations }: Scope, input: RestartRequest): Attempt {
  return {
    ...operations.metadata(actor, input),
    target: { game: operations.host.target.game },
    kind: "restart",
    receipt: { requestId: input.requestId, status: "running" },
  };
}

function recover({ operations: { owner } }: Scope, initial: Attempt) {
  return Effect.tryPromise(async () => {
    const prior = await owner.recoverAction(initial);
    if (!prior || prior === "conflict") return prior;
    if (prior.kind !== "restart") return "conflict" as const;
    const { receipt } = prior;
    return receipt.outcome ?? unknown(receipt.requestId);
  });
}

export function restartReceipt(context: Scope, input: RestartRequest) {
  return Effect.map(recover(context, attempt(context, input)), (prior) =>
    prior === "conflict" ? null : prior
  );
}

export function sendRestart(context: Scope, submitted: RestartRequest) {
  const input = structuredClone(submitted);
  const initial = attempt(context, input);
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
        const live = yield* observe(context);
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
              permissions: ["read", "restart"],
            },
          });
          const result = yield* play.restart.send({ requestId });
          const evidence = { requestId, reason: result.reason, dispatch: result.dispatch };
          if (result.requestId === requestId && Check(RestartOutcome, evidence)) outcome = evidence;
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
