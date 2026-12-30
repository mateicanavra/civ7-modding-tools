import { snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { snapshotLaunchEnvelope } from "@civ7/studio-run-workspace/launch-envelope";
import type {
  Current,
  Diagnostics,
  InstallationCheck,
  InstallationObservation,
  RunInput,
  RunReceipt,
  SaveInput,
  SaveLookup,
  SaveReceipt,
} from "../dto/index.js";
import type { Snapshot } from "../entities/index.js";
import type { MapRealization, OperationsAdapters } from "../ports/index.js";
import { type Admission, Ownership, sameOrigin } from "./ownership.js";
import { executeRun, type Run } from "./run.js";
import { executeSave, type Save } from "./save.js";

// Freeze the exact write conditions before the first await. Start and recovery
// must fingerprint the same submission, independently of the current file.
function snapshotSave(
  input: NonNullable<SaveLookup["expected"]>
): Parameters<MapRealization["prepareSource"]>[0] | undefined {
  const canonicalConfig = snapshotMapConfigEnvelope(input.canonicalConfig);
  if (!canonicalConfig) return undefined;
  return input.intent === "current"
    ? { intent: input.intent, canonicalConfig, startingCopy: { ...input.startingCopy } }
    : { intent: input.intent, canonicalConfig };
}

export class Operations {
  readonly owner: Ownership;
  private readonly allowed: Set<string>;
  constructor(readonly host: OperationsAdapters) {
    this.owner = new Ownership(host);
    this.allowed = new Set(host.allowedActors);
  }
  allows(actor: string) {
    return !!actor.trim() && this.allowed.has(actor);
  }
  metadata(actor: string, input: unknown) {
    const now = Date.now();
    return {
      actor,
      ...this.host.identity,
      target: this.host.target,
      createdAt: now,
      updatedAt: now,
      fingerprint: canonicalValueDigest(input),
    };
  }
  async startSave(actor: string, input: SaveInput): Promise<SaveReceipt | Admission> {
    const { requestId } = input;
    const origin = { ...input.origin };
    const draft = snapshotSave(input);
    if (!draft) return "request-validation";
    const initial: Save = {
      // The issuer is already persisted alongside the original draft fingerprint.
      ...this.metadata(actor, { requestId, ...draft }),
      kind: "save-deploy",
      receipt: { requestId, status: "running", phase: "queued", ok: true, recoveryActions: [] },
    };
    const key = { kind: initial.kind, requestId };
    const ticket = this.owner.ticket();
    const recover = async (): Promise<SaveReceipt | Admission | undefined> => {
      try {
        const prior = await this.owner.lookup(key, actor);
        if (!prior) return undefined;
        if (
          prior === "expired" ||
          prior.kind !== initial.kind ||
          !sameOrigin(prior, origin) ||
          prior.fingerprint !== initial.fingerprint
        )
          return "ownership";
        return prior.receipt;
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
    if (ticket !== this.owner.ticket()) return (await recover()) ?? "ownership";
    const writer = await this.owner.acquire(initial);
    if (typeof writer === "string") return (await recover()) ?? writer;
    // Admission has its own durable receipt. The writer's lifetime is independent
    // of the transport and is joined by the daemon's shutdown hook.
    void executeSave(this.owner, writer, initial, draft)
      .catch(
        (): Save => ({
          ...initial,
          receipt: {
            requestId,
            status: "failed",
            phase: "failed",
            ok: false,
            safeFailureCategory: "save",
            recoveryActions: ["inspect-deploy-output"],
          },
        })
      )
      .then((result) => this.owner.finish(writer, result));
    return initial.receipt;
  }
  async startRun(
    actor: string,
    requestId: string,
    input: RunInput
  ): Promise<RunReceipt | Admission> {
    if (!this.host.observation) return "dependency-unavailable";
    let launch;
    try {
      launch = snapshotLaunchEnvelope({
        ...input,
        seed: Number(input.seed),
        gameSeed: Number(input.gameSeed),
      });
    } catch {
      return "request-validation";
    }
    const diagnosticsId = crypto.randomUUID();
    const initial: Run = {
      ...this.metadata(actor, launch),
      kind: "run-in-game",
      sections: {},
      receipt: {
        requestId,
        diagnosticsId,
        status: "running",
        phase: "admitting-config",
        recoveryActions: [],
      },
    };
    const writer = await this.owner.acquire(initial);
    if (typeof writer === "string") return writer;
    void executeRun(this.owner, writer, initial, launch, this.host.observation).then((result) =>
      this.owner.finish(writer, result)
    );
    return initial.receipt;
  }
  async checkInstallation({
    configId,
    digest,
  }: InstallationCheck): Promise<InstallationObservation> {
    const ticket = this.owner.ticket();
    let result: InstallationObservation["result"] = "unavailable";
    if (typeof ticket === "number" && this.host.checkInstallation) {
      try {
        const observed = await this.host.checkInstallation({ configId, digest });
        // A writer can start and finish during the read. Never claim a lease to inspect it.
        if (this.owner.ticket() === ticket) result = observed;
      } catch {
        // A failed inspection says nothing about differences or an earlier Save.
      }
    }
    return { ...this.host.identity, observedAt: new Date().toISOString(), result };
  }
  async saveStatus(actor: string, { requestId, expected }: SaveLookup) {
    let submission;
    if (expected) {
      const draft = snapshotSave(expected);
      if (!draft) return undefined;
      submission = {
        origin: { ...expected.origin },
        fingerprint: canonicalValueDigest({ requestId, ...draft }),
      };
    }
    const record = await this.owner.lookup({ kind: "save-deploy", requestId }, actor, submission);
    if (record === "expired") return record;
    return record?.kind === "save-deploy" ? record.receipt : undefined;
  }
  async runStatus(actor: string, requestId: string, cancel = false) {
    const key = { kind: "run-in-game", requestId } as const;
    if (cancel) this.owner.cancel(key, actor);
    const record = await this.owner.lookup(key, actor);
    if (record === "expired") return record;
    return record?.kind === "run-in-game" ? record.receipt : undefined;
  }
  async current(actor: string): Promise<Current> {
    const snapshots = await this.owner.list(actor);
    const current: Current = {
      ...this.host.identity,
      ok: true,
      observedAt: new Date().toISOString(),
      saveDeploy: { active: null, recent: [] },
      runInGame: { active: null, recent: [] },
    };
    for (const snapshot of snapshots) {
      if (snapshot.kind === "save-deploy") {
        if (snapshot.receipt.status === "running") current.saveDeploy.active = snapshot.receipt;
        else current.saveDeploy.recent.push(snapshot.receipt);
      } else if (snapshot.kind === "run-in-game") {
        if (snapshot.receipt.status === "running") current.runInGame.active = snapshot.receipt;
        else current.runInGame.recent.push(snapshot.receipt);
      }
    }
    return current;
  }
  async diagnostics(actor: string, diagnosticsId: string): Promise<Diagnostics> {
    try {
      const snapshot = (await this.owner.list(actor, true)).find(
        (item: Snapshot) =>
          item.kind === "run-in-game" && item.receipt.diagnosticsId === diagnosticsId
      );
      if (snapshot?.kind !== "run-in-game")
        return { ok: false, diagnosticsId, reason: "not-found" };
      return {
        ok: true,
        diagnostics: {
          diagnosticsId,
          requestId: snapshot.receipt.requestId,
          createdAt: new Date(snapshot.createdAt).toISOString(),
          updatedAt: new Date(snapshot.updatedAt).toISOString(),
          // Copy only the closed caller summary. Raw log payloads, setup,
          // script paths and runtime snapshots stay in private storage.
          sections: {
            operation: snapshot.receipt,
            ...(snapshot.sections.dispatch === "sent" ||
            snapshot.sections.dispatch === "refused" ||
            snapshot.sections.dispatch === "indeterminate"
              ? { dispatch: snapshot.sections.dispatch }
              : {}),
          },
        },
      };
    } catch {
      return { ok: false, diagnosticsId, reason: "unavailable" };
    }
  }
}
