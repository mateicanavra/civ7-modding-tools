import {
  buildStudioRunGenerationManifest,
  buildStudioRunGenerationManifestPayload,
  runCorrelationForManifest,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
} from "@civ7/studio-run-workspace";
import type { LaunchEnvelope } from "@civ7/studio-run-workspace/launch-envelope";
import type { RunReceipt } from "../dto/index.js";
import type { Snapshot } from "../entities/index.js";
import type { GeneratedRun, RunObservation } from "../ports/index.js";
import { matches, observe, verifiedInstall } from "./evidence.js";
import type { MapReservation, Ownership } from "./ownership.js";

export type Run = Extract<Snapshot, { kind: "run-in-game" }>;
type Phase = Extract<RunReceipt, { status: "running" }>["phase"];
type Failure = Extract<RunReceipt, { status: "failed" }>["safeFailureCategory"];

const desiredScript = "{" + STUDIO_RUN_MOD_ID + "}/" + STUDIO_RUN_MAP_SCRIPT_PATH;
const playerIds = Object.freeze([0, 1, 2, 3, 4, 5] as const);

export function supportedLaunch({ canonicalConfig, worldSettings, setupConfig }: LaunchEnvelope) {
  // Resource labels identify the draft. Neither controls native placement.
  return (
    canonicalConfig.recipe === "standard" &&
    worldSettings.mapSize === "MAPSIZE_STANDARD" &&
    worldSettings.playerCount === playerIds.length &&
    (worldSettings.resources === undefined ||
      worldSettings.resources === "balanced" ||
      worldSettings.resources === "strategic") &&
    setupConfig.savedConfig === undefined &&
    (setupConfig.mapScript === undefined || setupConfig.mapScript === desiredScript) &&
    !Object.keys(setupConfig.gameOptions).length &&
    !Object.keys(setupConfig.mapOptions).length &&
    setupConfig.playerOptions.every(
      ({ playerId, options }) =>
        playerIds.some((id) => id === playerId) && !Object.keys(options).length
    )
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
  const base = { requestId, diagnosticsId };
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
    category = "runtime-control";
    const session = await observation.prepare({
      launchEnvelope,
      correlation: expected,
      desiredScript,
      playerIds,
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
    if (!matches(expected, generated.correlation)) throw new Error("Uncorrelated generation");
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
      category = "runtime-observation";
      await progress("observing-runtime");
      const { evidence, readFailed } = await observe(
        session,
        expected,
        installation,
        launchEnvelope
      );
      if (evidence) sections = { ...sections, authorship: evidence };
      receipt = failed(readFailed ? "runtime-observation" : "attribution");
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
