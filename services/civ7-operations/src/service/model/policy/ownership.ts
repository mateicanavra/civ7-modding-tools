import {
  decode,
  type Entry,
  expired,
  keyOf,
  type Snapshot,
  sameKey,
  withoutLocalOwner,
} from "../entities/index.js";
import type {
  InstallationLease,
  OperationKey,
  OperationsAdapters,
  TargetLease,
} from "../ports/index.js";

type Pending = {
  readonly key: OperationKey;
  readonly abort: AbortController;
  readonly done: Promise<void>;
  readonly resolve: () => void;
  entry?: Entry;
  sent: boolean;
};
export type Reservation = Pending & { readonly lease: TargetLease };
export type MapReservation = Reservation & { readonly installation: InstallationLease };
export type Admission = "ownership" | "dependency-unavailable" | "request-validation";

type MapOperation = Exclude<Snapshot, { kind: "autoplay" }>;
type Origin = OperationsAdapters["identity"];
function sameOrigin(a: Origin, b: Origin) {
  return a.serverInstanceId === b.serverInstanceId && a.serverStartedAt === b.serverStartedAt;
}

export class Ownership {
  private writer: Pending | undefined;
  private closed = false;
  private generation = 0;
  // Reconcile prior submissions even while busy. Reject fresh work if a writer
  // was active at submission or came and went during that lookup.
  ticket() {
    if (this.closed) return "dependency-unavailable";
    if (this.writer) return "ownership";
    return this.generation;
  }
  private readonly retained = new Map<string, Snapshot>();
  constructor(readonly host: OperationsAdapters) {
    host.onShutdown?.(() => this.drain());
  }
  private async drain() {
    this.closed = true;
    const writer = this.writer;
    if (writer?.key.kind === "run-in-game" && !writer.sent) writer.abort.abort();
    await writer?.done;
  }
  private notify(key: OperationKey) {
    try {
      this.host.publish({ type: "operation", key, observedAt: new Date().toISOString() });
    } catch {
      /* A lost invalidation cannot change a receipt. */
    }
  }
  private local(key: OperationKey) {
    const live = this.writer;
    if (live && sameKey(key, live.key)) return live.entry?.snapshot;
    const saved = this.retained.get(JSON.stringify([key.kind, key.requestId]));
    return saved && !expired(saved, Date.now()) ? saved : undefined;
  }
  private matched(snapshot: Snapshot, actor: string) {
    return (
      snapshot.actor === actor &&
      snapshot.target.game === this.host.target.game &&
      (snapshot.kind === "autoplay" ||
        (snapshot.target.installation !== undefined &&
          snapshot.target.installation === this.host.target.installation &&
          snapshot.target.source !== undefined &&
          snapshot.target.source === this.host.target.source))
    );
  }
  private async read(key: OperationKey) {
    let snapshot = this.local(key);
    if (!snapshot) {
      const record = await this.host.records.read(key);
      if (record && !sameKey(record.key, key)) throw new Error("Mismatched operation key");
      snapshot =
        this.local(key) ?? (record ? withoutLocalOwner(decode(record).snapshot) : undefined);
    }
    return snapshot;
  }
  async lookup(
    key: OperationKey,
    actor: string,
    expected?: { origin: Origin; fingerprint: string }
  ) {
    const snapshot = await this.read(key);
    if (!snapshot || !this.matched(snapshot, actor)) return undefined;
    if (
      expected &&
      (!sameOrigin(snapshot, expected.origin) || snapshot.fingerprint !== expected.fingerprint)
    )
      return undefined;
    if (expired(snapshot, Date.now())) return "expired" as const;
    return snapshot;
  }
  async list(actor: string, includeExpired = false) {
    const records = await this.host.records.list();
    const snapshots: Snapshot[] = [];
    const now = Date.now();
    for (const record of records) {
      if (record.key.kind === "mod-deploy" || this.local(record.key)) continue;
      const { snapshot } = decode(record);
      if (this.matched(snapshot, actor) && (includeExpired || !expired(snapshot, now)))
        snapshots.push(withoutLocalOwner(snapshot));
    }
    for (const [id, snapshot] of this.retained) {
      if (expired(snapshot, now)) this.retained.delete(id);
      else if (this.matched(snapshot, actor)) snapshots.push(snapshot);
    }
    const active = this.writer?.entry?.snapshot;
    if (active && this.matched(active, actor)) snapshots.push(active);
    return snapshots.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  cancel(verified: Extract<Snapshot, { kind: "run-in-game" }>) {
    const live = this.writer;
    const current = live?.entry?.snapshot;
    // Progress may have advanced while the exact read was in flight. Only
    // signal the local writer for this admission, still before dispatch.
    if (
      live &&
      !live.sent &&
      current?.kind === "run-in-game" &&
      current.receipt.diagnosticsId === verified.receipt.diagnosticsId &&
      sameKey(live.key, keyOf(verified)) &&
      this.matched(current, verified.actor) &&
      sameOrigin(current, verified) &&
      current.fingerprint === verified.fingerprint
    )
      live.abort.abort();
  }

  // Claim locally before any await. A busy caller never queues behind lease I/O.
  async claim(key: OperationKey): Promise<Reservation | Admission> {
    if (this.closed) return "dependency-unavailable";
    if (this.writer) return "ownership";
    this.generation++;
    let resolve!: () => void;
    const done = new Promise<void>((finish) => {
      resolve = finish;
    });
    const pending: Pending = { key, done, resolve, abort: new AbortController(), sent: false };
    this.writer = pending;
    try {
      const lease = await this.host.ownership.tryAcquire(this.host.target, key);
      if (!lease.acquired) {
        this.unlock(pending);
        return "ownership";
      }
      const writer = Object.assign(pending, { lease });
      if (this.closed) {
        await this.release(writer);
        return "dependency-unavailable";
      }
      return writer;
    } catch {
      this.unlock(pending);
      return "dependency-unavailable";
    }
  }
  async reserve(initial: MapOperation, origin: Origin) {
    const key = keyOf(initial);
    const ticket = this.ticket();
    const recover = async (): Promise<MapOperation | Admission | undefined> => {
      try {
        const prior = await this.read(key);
        if (!prior) return undefined;
        if (
          !this.matched(prior, initial.actor) ||
          expired(prior, Date.now()) ||
          prior.kind !== initial.kind ||
          !sameOrigin(prior, origin) ||
          prior.fingerprint !== initial.fingerprint
        )
          return "ownership";
        return prior;
      } catch {
        return "dependency-unavailable";
      }
    };
    const prior = await recover();
    if (prior) return prior;
    // A replacement may return the admitting daemon's receipt but cannot act on its behalf.
    if (!sameOrigin(initial, origin)) return "ownership";
    if (typeof ticket === "string") return ticket;
    // An identical submission may have won between lookup and acquisition.
    // Reconcile once without trying to claim or execute the operation again.
    if (ticket !== this.ticket()) return (await recover()) ?? "ownership";
    const writer = await this.acquire(initial);
    if (typeof writer === "string") return (await recover()) ?? writer;
    return writer;
  }
  private async acquire(snapshot: MapOperation): Promise<MapReservation | Admission> {
    if (!snapshot.target.source?.trim() || !snapshot.target.installation?.trim())
      return "dependency-unavailable";
    const key = keyOf(snapshot);
    const writer = await this.claim(key);
    if (typeof writer === "string") return writer;
    let installation: InstallationLease | undefined;
    try {
      const existing = await this.host.records.read(key);
      if (existing) {
        // Expiry removes a receipt from the recent view, never permission to
        // repeat the same identity. Retain diagnostics for explicit lookup.
        decode(existing);
        return "ownership";
      }
      if (this.closed || !writer.lease.tryBindInstallation) return "dependency-unavailable";
      const bound = writer.lease.tryBindInstallation();
      if (!bound) return "ownership";
      installation = bound;
      const mapWriter = Object.assign(writer, { installation });
      await this.admit(mapWriter, snapshot);
      return mapWriter;
    } catch {
      return "dependency-unavailable";
    } finally {
      if (!writer.entry) {
        try {
          await installation?.release();
        } catch {
          this.closed = true;
        } finally {
          await this.release(writer);
        }
      }
    }
  }
  async admit(writer: Reservation, snapshot: Snapshot) {
    if (this.closed || writer.entry || !sameKey(writer.key, keyOf(snapshot)))
      throw new Error("Invalid admission");
    await this.persist(writer, snapshot);
  }
  private async store(writer: Reservation, snapshot: Snapshot) {
    const revision = crypto.randomUUID();
    const stored = { key: writer.key, revision, content: JSON.stringify(snapshot) };
    let written: boolean;
    try {
      written = await this.host.records.write(stored, writer.entry?.revision ?? null);
    } catch (error) {
      // A lost acknowledgment can follow a successful commit. Only reconcile
      // a terminal Save here. Never advance a writer on an unacknowledged step.
      if (
        snapshot.kind !== "save-deploy" ||
        (snapshot.receipt.status !== "complete" && snapshot.receipt.status !== "failed")
      )
        throw error;
      const record = await this.host.records.read(writer.key);
      if (
        !record ||
        !sameKey(record.key, writer.key) ||
        record.revision !== revision ||
        record.content !== stored.content
      )
        throw error;
      return { revision, snapshot };
    }
    if (!written) throw new Error("Operation revision conflict");
    return { revision, snapshot };
  }
  async persist(writer: Reservation, snapshot: Snapshot) {
    writer.entry = await this.store(writer, snapshot);
    this.notify(writer.key);
  }
  async progress(writer: Reservation, snapshot: Snapshot) {
    await this.persist(writer, { ...snapshot, updatedAt: Date.now() });
  }
  // Keep the live, nonterminal projection through the last cleanup await.
  async finish(writer: Reservation | MapReservation, terminal: Snapshot) {
    let final: Snapshot = { ...terminal, updatedAt: Date.now() };
    try {
      // Other readers must never see a clean success while physical cleanup
      // can still fail. Keep the account writer through the final record write.
      if ("installation" in writer) {
        try {
          await writer.installation.release();
        } catch {
          this.closed = true;
          final = cleanupWarning(final);
        }
      }
      try {
        await this.store(writer, final);
      } catch {
        // Keep confirmed facts locally. A restart may see only the admission.
        this.retained.set(
          JSON.stringify([writer.key.kind, writer.key.requestId]),
          cleanupWarning(final)
        );
      }
    } finally {
      await this.release(writer);
      this.notify(writer.key);
    }
  }
  private unlock(writer: Pending) {
    if (this.writer === writer) this.writer = undefined;
    writer.resolve();
  }
  async release(writer: Reservation) {
    try {
      await writer.lease.release();
    } catch {
      this.closed = true;
    } finally {
      this.unlock(writer);
    }
  }
}

function cleanupWarning(value: Snapshot): Snapshot {
  if (value.kind === "save-deploy")
    return {
      ...value,
      receipt: {
        ...value.receipt,
        ok: false,
        status: "failed",
        phase: "failed",
        safeFailureCategory: "cleanup",
        recoveryActions: ["inspect-deploy-output"],
      },
    };
  if (value.kind === "run-in-game")
    return {
      ...value,
      receipt: {
        ...value.receipt,
        status: "uncertain",
        phase: "uncertain",
        safeFailureCategory: "cleanup",
        recoveryActions: ["copy-diagnostics", "retry-status"],
      },
    };
  return { ...value, receipt: { ...value.receipt, status: "uncertain" } };
}
