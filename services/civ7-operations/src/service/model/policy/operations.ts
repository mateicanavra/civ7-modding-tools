import { snapshotMapConfigEnvelope } from "@civ7/mapgen-config";
import { canonicalValueDigest } from "@civ7/studio-run-workspace";
import { snapshotLaunchEnvelope } from "@civ7/studio-run-workspace/launch-envelope";
import type {
  Current,
  Diagnostics,
  InstallationCheck,
  InstallationObservation,
  ReturnToMenuRequest,
  RunCancellation,
  RunInput,
  RunReceipt,
  SaveInput,
  SaveLookup,
  SaveReceipt,
} from "../dto/index.js";
import type { Snapshot } from "../entities/index.js";
import type { MapRealization, OperationsAdapters, PlayPermission } from "../ports/index.js";
import { type Admission, Ownership } from "./ownership.js";
import { executeRun, type Run, supportedLaunch } from "./run.js";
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

// Choice values can include authored text. Only callers recovering the full
// matching attempt receive them. Keep discovery and diagnostics summaries small.
function runSummary({ preHostSetup: _private, ...summary }: RunReceipt): RunReceipt {
  return summary;
}

function snapshotRun(input: RunInput) {
  try {
    return snapshotLaunchEnvelope(input);
  } catch {
    return undefined;
  }
}

export class Operations {
  readonly owner: Ownership;
  private readonly actors = new Map<
    string,
    { play: ReadonlySet<PlayPermission>; canExit: boolean }
  >();
  constructor(readonly host: OperationsAdapters) {
    for (const { actor, playPermissions = [], canExit } of host.allowedActors) {
      if (!actor.trim() || this.actors.has(actor))
        throw new Error("Expected a unique, nonblank Operations actor.");
      this.actors.set(actor, { play: new Set(playPermissions), canExit: canExit === true });
    }
    this.owner = new Ownership(host);
  }
  allows(actor: string) {
    return this.actors.has(actor);
  }
  allowsExit(actor: string) {
    return this.actors.get(actor)?.canExit === true;
  }
  allowsPlay(actor: string, permission: PlayPermission) {
    const grants = this.actors.get(actor)?.play;
    return !!grants?.has("read") && grants.has(permission);
  }
  // One outstanding confirmation per allowed actor, scoped to this daemon.
  // Recovery consults durable attempts first and never needs this review.
  private readonly menuReviews = new Map<string, string>();
  reviewReturnToMenu(actor: string, request: ReturnToMenuRequest) {
    this.menuReviews.set(actor, canonicalValueDigest(request));
  }
  takeReturnToMenuReview(actor: string, fingerprint: string) {
    if (this.menuReviews.get(actor) !== fingerprint) return false;
    this.menuReviews.delete(actor);
    return true;
  }
  metadata(actor: string, input: unknown) {
    const now = Date.now();
    return {
      actor,
      ...this.host.identity,
      target: { ...this.host.target },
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
    const writer = await this.owner.reserve(initial, origin);
    if (typeof writer === "string") return writer;
    if ("kind" in writer) return writer.kind === initial.kind ? writer.receipt : "ownership";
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
  async startRun(actor: string, input: RunInput): Promise<RunReceipt | Admission> {
    const { requestId } = input;
    const origin = { ...input.origin };
    const launch = snapshotRun(input);
    if (!launch) return "request-validation";
    const observation = this.host.observation?.forAttempt();
    const diagnosticsId = crypto.randomUUID();
    const initial: Run = {
      ...this.metadata(actor, launch),
      kind: "run-in-game",
      sections: {},
      receipt: {
        requestId,
        diagnosticsId,
        setupWrites: "none",
        host: "withheld",
        status: "running",
        phase: "admitting-config",
        recoveryActions: [],
      },
    };
    const refusal = !observation
      ? "dependency-unavailable"
      : !supportedLaunch(launch) || !this.host.supportsDraft(launch)
        ? "request-validation"
        : undefined;
    const writer = await this.owner.reserve(initial, origin, refusal);
    if (typeof writer === "string") return writer;
    if ("kind" in writer)
      return writer.kind === initial.kind ? this.owner.runReceipt(writer) : "ownership";
    if (!observation) throw new Error("Run admitted without a shell adapter.");
    void executeRun(this.owner, writer, initial, launch, observation).then((result) =>
      this.owner.finish(writer, result)
    );
    return this.owner.runReceipt(initial);
  }
  async checkInstallation(input: InstallationCheck): Promise<InstallationObservation> {
    const ticket = this.owner.ticket();
    let result: InstallationObservation["result"] = "unavailable";
    if (typeof ticket === "number" && this.host.checkInstallation) {
      try {
        const observed = await this.host.checkInstallation({ ...input });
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
  async runStatus(
    actor: string,
    input: RunInput,
    intent?: "cancel" | RunCancellation["condition"]
  ) {
    const launch = snapshotRun(input);
    if (!launch) return undefined;
    const { requestId } = input;
    const origin = { ...input.origin };
    const metadata = this.metadata(actor, launch);
    if (intent === "only-if-unadmitted") {
      await this.owner.withdraw(
        {
          ...metadata,
          kind: "run-in-game",
          sections: {},
          receipt: {
            requestId,
            diagnosticsId: crypto.randomUUID(),
            status: "cancelled",
            phase: "cancelled",
            settled: true,
            setupWrites: "none",
            host: "withheld",
            safeFailureCategory: "operation-cancelled",
            recoveryActions: [],
          },
        },
        origin
      );
    }
    const record = await this.owner.lookup({ kind: "run-in-game", requestId }, actor, {
      origin,
      fingerprint: metadata.fingerprint,
    });
    if (record === "expired") return record;
    if (record?.kind !== "run-in-game") return undefined;
    return this.owner.runReceipt(record, intent === "cancel");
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
        const summary = runSummary(snapshot.receipt);
        if (summary.status === "running") current.runInGame.active = summary;
        else current.runInGame.recent.push(summary);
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
            operation: runSummary(snapshot.receipt),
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
