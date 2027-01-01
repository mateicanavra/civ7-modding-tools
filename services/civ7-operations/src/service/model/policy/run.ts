import {
  buildStudioRunGenerationManifest,
  buildStudioRunGenerationManifestPayload,
  runCorrelationForManifest,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
} from "@civ7/studio-run-workspace";
import {
  type LaunchEnvelope,
  preHostSetup,
  setupIssue,
} from "@civ7/studio-run-workspace/launch-envelope";
import { Check } from "typebox/value";
import type { RunReceipt } from "../dto/index.js";
import type { Snapshot } from "../entities/index.js";
import type { GeneratedRun, RunObservation } from "../ports/index.js";
import { matches, observe, verifiedInstall } from "./evidence.js";
import type { MapReservation, Ownership } from "./ownership.js";

export type Run = Extract<Snapshot, { kind: "run-in-game" }>;
type Phase = Extract<RunReceipt, { status: "running" }>["phase"];
type Failure = Extract<RunReceipt, { status: "failed" }>["safeFailureCategory"];

const desiredScript = "{" + STUDIO_RUN_MOD_ID + "}/" + STUDIO_RUN_MAP_SCRIPT_PATH;
// The selected product owns supported sizes and rosters. The envelope already
// validates the option groups and excludes lifecycle-owned parameter IDs.
export function supportedLaunch({ worldSettings, setupConfig }: LaunchEnvelope) {
  const { playerCount, resources } = worldSettings;
  return (
    playerCount !== undefined &&
    playerCount >= 2 &&
    (resources === undefined || resources === "balanced" || resources === "strategic") &&
    (setupConfig.mapScript === undefined || setupConfig.mapScript === desiredScript) &&
    setupConfig.playerOptions.every(({ playerId }) => playerId < playerCount)
  );
}

type Exposure = Required<Pick<RunReceipt, "setupWrites" | "host">>;

export async function executeRun(
  owner: Ownership,
  writer: MapReservation,
  initial: Run,
  launchEnvelope: LaunchEnvelope,
  observation: RunObservation
): Promise<Run> {
  const { requestId, diagnosticsId } = initial.receipt;
  const base: Pick<RunReceipt, "requestId" | "diagnosticsId" | "setupIssue" | "preHostSetup"> = {
    requestId,
    diagnosticsId,
  };
  const exposure: Exposure = { setupWrites: "none", host: "withheld" };
  const { signal } = writer.abort;
  const { realization } = writer.installation;
  let generated: GeneratedRun | undefined;
  let unverifiedPromotion = false;
  let category: Failure = "artifact-generation";
  let sections: Record<string, unknown> = {};
  const failed = (safeFailureCategory: Failure): RunReceipt =>
    exposure.setupWrites !== "none" || exposure.host !== "withheld" || unverifiedPromotion
      ? {
          ...base,
          ...exposure,
          status: "uncertain",
          phase: "uncertain",
          safeFailureCategory,
          recoveryActions: ["copy-diagnostics", "retry-status"],
        }
      : {
          ...base,
          ...exposure,
          status: "failed",
          phase: "failed",
          safeFailureCategory,
          recoveryActions: ["copy-diagnostics"],
        };
  const progress = async (phase: Phase, pending: Partial<Exposure> = {}) => {
    signal.throwIfAborted();
    await owner.progress(writer, {
      ...initial,
      sections,
      receipt: { ...base, ...exposure, ...pending, status: "running", phase, recoveryActions: [] },
    });
    signal.throwIfAborted();
  };
  let receipt: RunReceipt;
  try {
    const input = { requestId, launchEnvelope };
    const expected = runCorrelationForManifest(
      buildStudioRunGenerationManifest(buildStudioRunGenerationManifestPayload(input))
    );
    sections = { correlation: expected };
    signal.throwIfAborted();
    category = "deployment";
    const registration = await realization.checkDraftRegistration(launchEnvelope);
    signal.throwIfAborted();
    if (registration !== "ready") {
      base.setupIssue = {
        check: registration === "missing" ? "controller-missing" : "controller-mismatch",
      };
      throw new Error("Controller draft registration unavailable");
    }
    category = "runtime-control";
    const session = await observation.prepare({
      launchEnvelope,
      correlation: expected,
      desiredScript,
      report(sample) {
        if ("setupIssue" in sample) {
          if (Check(setupIssue, sample.setupIssue))
            base.setupIssue = structuredClone(sample.setupIssue);
        } else if (Check(preHostSetup, sample.preHostSetup)) {
          base.preHostSetup = structuredClone(sample.preHostSetup);
        }
      },
    });
    category = "artifact-generation";
    await progress("generating-artifacts");
    const manifest = await realization.writeManifest(input, signal);
    signal.throwIfAborted();
    if (
      !matches(expected, manifest.correlation) ||
      manifest.runArtifactId !== expected.runArtifactId ||
      manifest.generationManifestDigest !== expected.generationManifestDigest
    )
      throw new Error("Uncorrelated manifest");
    generated = await realization.generate(manifest, signal);
    if (
      !matches(expected, generated.correlation) ||
      generated.generatedModFileCount !== 1 ||
      !/^[a-f0-9]{64}$/.test(generated.generatedModDigest)
    )
      throw new Error("Expected one identified draft script for this request");
    category = "deployment";
    await progress("deploying");
    const installation = await realization.deployTemporary(generated, signal, () => {
      unverifiedPromotion = true;
    });
    signal.throwIfAborted();
    category = "attribution";
    if (!verifiedInstall(expected, generated, installation))
      throw new Error("Unverified installation");
    unverifiedPromotion = false;
    sections = { ...sections, materialization: installation.materialization };
    category = "runtime-control";
    signal.throwIfAborted();
    // Persist the worst possible exposure before crossing each native boundary.
    // A lost setup response can never leave a deferred host call behind.
    let ready = true;
    if (session.apply) {
      await progress("starting-game", { setupWrites: "possible" });
      signal.throwIfAborted();
      writer.cancellationClosed = true;
      exposure.setupWrites = "possible";
      const result = await session.apply(installation);
      exposure.setupWrites = result.setupWrites;
      ready = result.ready;
    }
    if (ready) {
      await progress("starting-game", { host: "unknown" });
      signal.throwIfAborted();
      writer.cancellationClosed = true;
      exposure.host = "unknown";
      exposure.host = await session.hostStart(installation);
    }
    if (exposure.host === "withheld" && exposure.setupWrites === "none")
      sections = { ...sections, dispatch: "refused" };
    if (exposure.host === "unknown") sections = { ...sections, dispatch: "indeterminate" };
    if (exposure.host !== "returned-true") {
      // A withheld or negative host result is evidence too. Preserve it
      // before cleanup, which can fail independently of the native call.
      await progress("starting-game");
      receipt = failed("runtime-control");
    } else {
      sections = { ...sections, dispatch: "sent" };
      // Checkpoint the native reply before cleanup. Ordinary Studio has no world
      // readers. Instrumented hosts can retain evidence independently of dispatch.
      category = "ownership";
      const instrumented = session.readSetup || session.readRuntime || session.readFreshLog;
      await progress(instrumented ? "observing-runtime" : "starting-game");
      receipt = {
        ...base,
        ...exposure,
        host: exposure.host,
        status: "acknowledged",
        phase: "acknowledged",
        recoveryActions: [],
      };
      if (instrumented) {
        category = "runtime-observation";
        const { evidence, readFailed } = await observe(
          session,
          expected,
          installation,
          launchEnvelope
        );
        if (evidence) sections = { ...sections, authorship: evidence };
        if (readFailed) receipt = failed(category);
      }
    }
  } catch {
    receipt =
      signal.aborted && !writer.cancellationClosed && !unverifiedPromotion
        ? {
            ...base,
            ...exposure,
            status: "cancelled",
            phase: "cancelled",
            safeFailureCategory: "operation-cancelled",
            recoveryActions: [],
          }
        : failed(category);
  }
  writer.cancellationClosed = true;
  if (generated) {
    try {
      await generated.cleanup();
    } catch {
      receipt = failed("cleanup");
    }
  }
  return { ...initial, sections, receipt };
}
