import type { AutoplayOutcome, StartReceipt } from "../dto/index.js";
import { decode } from "../entities/index.js";
import type { OperationsAdapters } from "../ports/index.js";
import type { Operations } from "./operations.js";

export function uncertain(requestId: string): AutoplayOutcome {
  return {
    requestId,
    status: "uncertain",
    reason: "dispatch-unknown",
    dispatch: "indeterminate",
    configuration: "unknown",
    noRepeat: true,
    next: "reconcile",
  };
}

type Attempt = {
  outcome: AutoplayOutcome;
  revision: string;
  fingerprint: string;
  playerId: number;
  realm: "game" | "shell";
  boot: string;
};

export async function startHistory(host: OperationsAdapters, actor: string) {
  let otherActorEffect = false;
  const attempts = new Map<string, Attempt>();
  const successor = new Map<string | undefined, Attempt>();
  for (const stored of await host.records.list()) {
    if (stored.key.kind !== "autoplay") continue;
    const { snapshot, revision } = decode(stored);
    if (
      snapshot.kind !== "autoplay" ||
      snapshot.receipt.action !== "start" ||
      snapshot.target.game !== host.target.game
    )
      continue;
    const { start, receipt, fingerprint } = snapshot;
    const outcome = receipt.outcome ?? uncertain(receipt.requestId);
    if (snapshot.actor !== actor) {
      // Changing credentials cannot authorize replay or reveal the other receipt.
      if (outcome.dispatch !== "not-dispatched") otherActorEffect = true;
      continue;
    }
    if (!start) throw new Error("Unscoped autoplay start");
    if (
      outcome.requestId !== receipt.requestId ||
      attempts.has(receipt.requestId) ||
      successor.has(start.previous)
    )
      throw new Error("Invalid autoplay history");
    const attempt = {
      outcome,
      revision,
      fingerprint,
      playerId: start.playerId,
      realm: start.realm,
      boot: start.boot,
    };
    attempts.set(receipt.requestId, attempt);
    successor.set(start.previous, attempt);
  }

  // Follow admission order, independent of clocks, directory order or restarts.
  // An unsent successor advances the review revision but cannot replace the effect.
  let latest: Attempt | undefined;
  let prior: Attempt | undefined;
  for (let i = 0; i < attempts.size; i++) {
    latest = successor.get(latest?.outcome.requestId);
    if (!latest) throw new Error("Incomplete autoplay history");
    if (latest.outcome.dispatch !== "not-dispatched") prior = latest;
  }
  const review =
    prior && latest
      ? {
          priorStart: prior.outcome,
          decisionAfter: { requestId: prior.outcome.requestId, revision: latest.revision },
          ...(latest !== prior && { refusedSuccessor: latest.outcome }),
        }
      : undefined;
  return { attempts, latest, review, prior, otherActorEffect };
}

export async function readStartReceipt(
  operations: Operations,
  actor: string,
  requestId?: string
): Promise<StartReceipt> {
  const { host } = operations;
  const { attempts, review } = await startHistory(host, actor);
  const receipt = requestId === undefined ? review?.priorStart : attempts.get(requestId)?.outcome;
  if (!review || receipt !== review.priorStart)
    return { receipt: receipt ?? null, decisionAfter: null };
  const { priorStart, ...decision } = review;
  return { receipt: priorStart, ...decision };
}
