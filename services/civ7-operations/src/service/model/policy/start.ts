import { Effect } from "effect";
import { Check } from "typebox/value";
import type { Context } from "../../base.js";
import {
  type InstalledStartInput,
  type InstalledStartOutcome,
  StartRefusal,
  StartRequest,
} from "../dto/index.js";
import type { Snapshot } from "../entities/index.js";
import { withAction } from "./action.js";

type Scope = { actor: string; operations: Context["deps"]["operations"] };
type Attempt = Extract<Snapshot, { kind: "start" }>;
type Outcome = InstalledStartOutcome;

export function prepareStart({ operations: { host } }: Scope, submitted: InstalledStartInput) {
  const input = structuredClone(submitted);
  return Effect.tryPromise(async () => {
    const start = host.installedStart?.forAttempt();
    if (!start || !host.target.installation) return null;
    const map = await start.read(input);
    if (!map || map.modId !== input.modId) return null;
    const target = await start.prepare(input, map.mapScript);
    if (!target) return null;
    if ("kind" in target) {
      const refusal = { ...target, requestId: input.requestId };
      return Check(StartRefusal, refusal) ? refusal : null;
    }
    const request = {
      ...input,
      action: "start",
      inventoryDigest: map.inventoryDigest,
      expectedTarget: {
        mapScript: map.mapScript,
        serverInstanceId: host.identity.serverInstanceId,
        target,
      },
    };
    return Check(StartRequest, request) ? request : null;
  }).pipe(Effect.catch(() => Effect.succeed(null)));
}

function refused(requestId: string, reason: string): Outcome {
  return { requestId, setupWrites: "none", host: "withheld", reason };
}
function attempt({ operations, actor }: Scope, input: StartRequest): Attempt {
  const { game, installation } = operations.host.target;
  return {
    ...operations.metadata(actor, input),
    target: { game, ...(installation ? { installation } : {}) },
    kind: "start",
    receipt: {
      requestId: input.requestId,
      status: "running",
      outcome: refused(input.requestId, "pending"),
    },
  };
}

function recover({ operations: { owner } }: Scope, initial: Attempt) {
  return Effect.tryPromise(async () => {
    const prior = await owner.recoverAction(initial);
    if (!prior) return null;
    if (prior === "conflict" || prior.kind !== "start") return "conflict" as const;
    return prior.receipt.outcome;
  });
}
export function startReceipt(context: Scope, input: StartRequest) {
  return Effect.map(recover(context, attempt(context, input)), (value) =>
    value === "conflict" ? null : value
  );
}

export function sendStart(context: Scope, submitted: StartRequest) {
  const input = structuredClone(submitted);
  const { requestId, modId, inventoryDigest, expectedTarget } = input;
  const { host, owner } = context.operations;
  const initial = attempt(context, input);
  const refuse = (reason: string) => refused(requestId, reason);
  let outcome = initial.receipt.outcome;
  const snapshot = (status: Attempt["receipt"]["status"]): Attempt => ({
    ...initial,
    receipt: { requestId, status, outcome },
  });
  return withAction(
    owner,
    initial,
    () => recover(context, initial),
    refuse,
    (writer) =>
      Effect.tryPromise(async () => {
        if (host.identity.serverInstanceId !== expectedTarget.serverInstanceId)
          return refuse("target-changed");
        if (!host.installedStart || !host.target.installation || !writer.lease.tryBindInstallation)
          return refuse("unavailable");
        const installation = writer.lease.tryBindInstallation();
        if (!installation) return refuse("installation-busy");
        Object.assign(writer, { installation });
        const start = host.installedStart.forAttempt();
        const read = () => installation.readInstalledMap?.(input);
        const map = await read();
        if (
          !map ||
          map.inventoryDigest !== inventoryDigest ||
          map.modId !== modId ||
          map.mapScript !== expectedTarget.mapScript
        )
          return refuse("installation-changed");
        const { mapScript } = map;
        const session = await start.bind(input, mapScript, async () => {
          const current = await read();
          return (
            current?.inventoryDigest === inventoryDigest &&
            current.modId === modId &&
            current.mapScript === mapScript
          );
        });
        if (!session) return refuse("shell-unavailable");

        // Commit the maximum possible exposure before crossing each native boundary.
        // A lost setup reply never grants Host. A lost Host reply never grants another Host.
        if (session.apply) {
          outcome = {
            requestId,
            mapScript,
            setupWrites: "possible",
            host: "withheld",
            reason: "setup-unverified",
          };
          await owner.admit(writer, snapshot("running"));
          const result = await session.apply();
          outcome = { ...outcome, setupWrites: result.setupWrites };
          if (!result.ready || result.setupWrites !== "observed") return outcome;
        }
        const beforeHost: Outcome = {
          ...outcome,
          mapScript,
          host: "unknown",
          reason: "host-unverified",
        };
        const pending = { ...initial, receipt: { ...initial.receipt, outcome: beforeHost } };
        if (writer.entry) await owner.progress(writer, pending);
        else await owner.admit(writer, pending);
        outcome = beforeHost;
        const result = await session.hostStart();
        outcome = {
          ...outcome,
          host: result,
          reason: result === "unknown" ? "host-unverified" : "host-" + result,
        };
        return outcome;
      }),
    () =>
      snapshot(
        outcome.host === "unknown" || outcome.setupWrites === "possible" ? "uncertain" : "settled"
      )
  );
}
