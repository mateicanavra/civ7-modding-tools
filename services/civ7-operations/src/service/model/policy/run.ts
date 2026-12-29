import {
  buildStudioRunGenerationManifest,
  buildStudioRunGenerationManifestPayload,
  runCorrelationForManifest,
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

export async function executeRun(
  owner: Ownership,
  writer: MapReservation,
  initial: Run,
  launchEnvelope: LaunchEnvelope,
  observation: RunObservation
): Promise<Run> {
  const { requestId, diagnosticsId } = initial.receipt;
  const base = { requestId, diagnosticsId };
  const { signal } = writer.abort;
  const { realization } = writer.installation;
  let generated: GeneratedRun | undefined;
  let unverifiedPromotion = false;
  let category: Failure = "artifact-generation";
  let sections: Record<string, unknown> = {};
  const failed = (safeFailureCategory: Failure): RunReceipt =>
    writer.sent || unverifiedPromotion
      ? {
          ...base,
          status: "uncertain",
          phase: "uncertain",
          safeFailureCategory,
          recoveryActions: ["copy-diagnostics", "retry-status"],
        }
      : {
          ...base,
          status: "failed",
          phase: "failed",
          safeFailureCategory,
          recoveryActions: ["copy-diagnostics"],
        };
  const progress = async (phase: Phase) => {
    signal.throwIfAborted();
    await owner.progress(writer, {
      ...initial,
      sections,
      receipt: { ...base, status: "running", phase, recoveryActions: [] },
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
    const session = await observation.prepare({ launchEnvelope, installation });
    await progress("starting-game");
    // No await between the last cancellation check and entering native dispatch.
    signal.throwIfAborted();
    writer.sent = true;
    const dispatch = await session.launch();
    sections = { ...sections, dispatch };
    if (dispatch === "refused") {
      writer.sent = false;
      receipt = failed("runtime-control");
    } else if (dispatch !== "sent") {
      receipt = failed("runtime-control");
    } else {
      category = "runtime-observation";
      await progress("observing-runtime");
      const evidence = await observe(session, expected, installation, launchEnvelope);
      if (evidence) sections = { ...sections, authorship: evidence };
      if (evidence?.status === "complete") {
        receipt = { ...base, status: "completed", phase: "completed", recoveryActions: [] };
      } else receipt = failed("attribution");
    }
  } catch {
    receipt =
      signal.aborted && !writer.sent && !unverifiedPromotion
        ? {
            ...base,
            status: "cancelled",
            phase: "cancelled",
            safeFailureCategory: "operation-cancelled",
            recoveryActions: [],
          }
        : failed(category);
  }
  if (generated) {
    try {
      await generated.cleanup();
    } catch {
      receipt = failed("cleanup");
    }
  }
  return { ...initial, sections, receipt };
}
