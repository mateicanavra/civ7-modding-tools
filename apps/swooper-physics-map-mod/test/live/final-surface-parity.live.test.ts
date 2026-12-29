#!/usr/bin/env bun

import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import type { createLocalClient } from "@civ7/local-api/client";
import {
  type RunCorrelation,
  runCorrelationForManifest,
  type StudioRunGenerationManifest,
} from "@civ7/studio-run-workspace";
import {
  type PublishJsonEvidenceOptions,
  type PublishJsonEvidenceResult,
  publishJsonEvidence,
} from "@swooper/mapgen-diagnostics";
import {
  buildStandardParityReport,
  resolveStandardParityReplayInput,
  runResolvedStandardParityReplay,
  type StandardParityReport,
  type StandardParityReportState,
} from "@swooper/swooper-physics/standard/parity";
import {
  projectStandardLiveParityCapture,
  type StandardLiveObservation,
} from "../runtime/live-observation.fixture.js";
import { readStudioRunGenerationManifest } from "../runtime/run-manifest.fixture.js";

type ParsedOptions = {
  requestId?: string;
  diagnosticsId?: string;
  evidenceFile: string;
  manifest: string;
  output?: string;
  help: boolean;
};
export type FinalSurfaceParityArgs = Readonly<ParsedOptions>;
const usage = `Usage:
 nx run swooper-physics-mod:verify:final-surface-parity -- --evidence-file <saved-operation.json> --manifest <generation-manifest.json> [--request-id <id> | --diagnostics-id <id>] [--output <path>]

The evidence file is the private run snapshot, not a public receipt. Select an
ID to corroborate the completion with the local daemon. Full-grid Controller
observation is unqualified; replay alone cannot prove live parity.`;

type RunReads = Pick<ReturnType<typeof createLocalClient>["runInGame"], "status" | "diagnostics">;
export type RunInGameOperationStatus = Awaited<ReturnType<RunReads["status"]>>;
export type RunDiagnosticsLookupResult = Awaited<ReturnType<RunReads["diagnostics"]>>;

/** Raw private authorship evidence paired with its validated generation manifest. */
export type FinalSurfaceParityEvidence = Readonly<{
  exactAuthorshipEvidence: unknown;
  manifest: StudioRunGenerationManifest;
}>;

type CorrelationFailedOutput = Readonly<{
  schemaVersion: 1;
  kind: "standard-final-surface-parity";
  ok: false;
  status: "correlation-failed";
  correlation: RunCorrelation;
  failureLinks: ReadonlyArray<string>;
  unresolvedLinks: ReadonlyArray<string>;
}>;

type CorrelationBlockedOutput = Readonly<{
  schemaVersion: 1;
  kind: "standard-final-surface-parity";
  ok: false;
  status: "correlation-blocked";
  correlation: RunCorrelation;
  unresolvedLinks: ReadonlyArray<string>;
}>;

type ParityReportOutput = Readonly<{
  schemaVersion: 1;
  kind: "standard-final-surface-parity";
  ok: boolean;
  status: StandardParityReportState;
  correlation: RunCorrelation;
  observation: StandardLiveObservation["identity"];
  report: StandardParityReport;
}>;

type UnqualifiedOutput = Readonly<{
  schemaVersion: 1;
  kind: "standard-final-surface-parity";
  ok: false;
  status: "observation-unqualified";
  correlation: RunCorrelation;
  replay: ReturnType<typeof runResolvedStandardParityReplay>["identity"];
  unresolvedLinks: readonly string[];
}>;
export type FinalSurfaceParityOutput =
  CorrelationFailedOutput | CorrelationBlockedOutput | UnqualifiedOutput | ParityReportOutput;

export type FinalSurfaceParityCommandDependencies = Readonly<{
  readPublic?: RunReads;
  observeMapSurface?: (correlation: RunCorrelation) => Promise<StandardLiveObservation>;
  publish: (options: PublishJsonEvidenceOptions) => PublishJsonEvidenceResult;
  stdout: (message: string) => void;
  stderr: (message: string) => void;
}>;

const defaultDependencies: FinalSurfaceParityCommandDependencies = {
  publish: publishJsonEvidence,
  stdout: (message) => console.log(message),
  stderr: (message) => console.error(message),
};

export function parseFinalSurfaceParityArgs(argv: string[]): FinalSurfaceParityArgs {
  const args: ParsedOptions = { evidenceFile: "", manifest: "", help: false };
  const seen = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i]!;
    if (key === "--help" || key === "-h") {
      args.help = true;
      continue;
    }
    if (seen.has(key)) throw new Error("Duplicate option: " + key);
    seen.add(key);
    const value = argv[++i];
    if (!value || value.startsWith("--")) throw new Error("Missing value for " + key);
    switch (key) {
      case "--evidence-file":
        args.evidenceFile = value;
        break;
      case "--manifest":
        args.manifest = value;
        break;
      case "--request-id":
        args.requestId = value;
        break;
      case "--diagnostics-id":
        args.diagnosticsId = value;
        break;
      case "--output":
        args.output = value;
        break;
      default:
        throw new Error("Unknown argument: " + key);
    }
  }
  if (args.requestId && args.diagnosticsId) throw new Error("Choose only one public identifier.");
  if (!args.help && (!args.evidenceFile || !args.manifest))
    throw new Error("--evidence-file and --manifest are required.");
  return args;
}

/** Never take a filesystem location from a receipt or a remotely returned object. */
export async function loadFinalSurfaceParityEvidence(
  args: FinalSurfaceParityArgs,
  readPublic?: RunReads
): Promise<FinalSurfaceParityEvidence> {
  const snapshot: unknown = JSON.parse(readFileSync(args.evidenceFile, "utf8"));
  const manifest = await readStudioRunGenerationManifest(args.manifest);
  const evidence = extractFinalSurfaceParityEvidence(snapshot, manifest);
  const { requestId, diagnosticsId } = evidence;
  if (args.requestId && args.requestId !== requestId)
    throw new Error("Expected request id mismatch.");
  if (args.diagnosticsId && args.diagnosticsId !== diagnosticsId)
    throw new Error("Expected diagnostics id mismatch.");
  if (args.requestId || args.diagnosticsId) {
    let status: RunInGameOperationStatus;
    let lookup: RunDiagnosticsLookupResult;
    try {
      const client = readPublic ?? (await localReads());
      status = await client.status({ requestId });
      if (
        status.requestId !== requestId ||
        status.diagnosticsId !== diagnosticsId ||
        status.status !== "completed" ||
        status.phase !== "completed"
      )
        throw new Error();
      lookup = await client.diagnostics({ diagnosticsId });
    } catch {
      // A transport error may include credentials or the original response body.
      throw new Error("Local API completion could not be confirmed.");
    }
    if (
      !lookup.ok ||
      lookup.diagnostics.diagnosticsId !== diagnosticsId ||
      lookup.diagnostics.requestId !== requestId
    ) {
      throw new Error("Local API diagnostics unavailable or mismatched.");
    }
  }
  return evidence;
}

async function localReads(): Promise<RunReads> {
  const token = process.env.CIV7_LOCAL_API_TOKEN;
  if (!token?.trim()) throw new Error("Local credential unavailable.");
  const { createLocalClient } = await import("@civ7/local-api/client");
  return createLocalClient({
    url: "http://127.0.0.1:5174/rpc",
    headers: { Authorization: "Bearer " + token },
  }).runInGame;
}

export function extractFinalSurfaceParityEvidence(
  snapshot: unknown,
  manifest: StudioRunGenerationManifest
) {
  if (!isRecord(snapshot) || snapshot.kind !== "run-in-game")
    throw new Error("Expected a run-in-game snapshot.");
  const receipt = recordValue(snapshot, "receipt");
  if (!receipt || receipt.status !== "completed" || receipt.phase !== "completed")
    throw new Error("A completed receipt is required.");
  const requestId = requiredString(receipt.requestId, "receipt request id");
  const diagnosticsId = requiredString(receipt.diagnosticsId, "receipt diagnostics id");
  const sections = recordValue(snapshot, "sections");
  if (sections?.dispatch !== "sent") throw new Error("Missing confirmed dispatch.");
  const deployment = recordValue(sections, "materialization");
  const authorship = recordValue(sections, "authorship");
  if (
    !deployment ||
    (authorship?.status === "complete" &&
      !isDeepStrictEqual(deployment, authorship.materialization))
  ) {
    throw new Error("Missing or conflicting deployment evidence.");
  }
  const correlation = recordValue(sections, "correlation");
  const expected = runCorrelationForManifest(manifest);
  if (requestId !== expected.requestId) throw new Error("Generation manifest request mismatch.");
  for (const key of Object.keys(expected) as (keyof RunCorrelation)[]) {
    if (correlation?.[key] !== expected[key])
      throw new Error("Generation manifest correlation mismatch: " + key);
  }
  return { requestId, diagnosticsId, manifest, exactAuthorshipEvidence: sections.authorship };
}

/** Runs correlation, replay, one coherent live observation, and report composition. */
async function runFinalSurfaceParity(
  args: FinalSurfaceParityArgs,
  dependencies: Pick<FinalSurfaceParityCommandDependencies, "readPublic" | "observeMapSurface">
): Promise<FinalSurfaceParityOutput> {
  const evidence = await loadFinalSurfaceParityEvidence(args, dependencies.readPublic);
  const correlation = runCorrelationForManifest(evidence.manifest);
  const resolution = resolveStandardParityReplayInput({
    exactAuthorship: evidence.exactAuthorshipEvidence,
    manifest: evidence.manifest,
  });

  if (resolution.status === "failed") {
    return {
      schemaVersion: 1,
      kind: "standard-final-surface-parity",
      ok: false,
      status: "correlation-failed",
      correlation,
      failureLinks: resolution.failureLinks,
      unresolvedLinks: resolution.unresolvedLinks,
    };
  }
  if (resolution.status === "blocked") {
    return {
      schemaVersion: 1,
      kind: "standard-final-surface-parity",
      ok: false,
      status: "correlation-blocked",
      correlation,
      unresolvedLinks: resolution.unresolvedLinks,
    };
  }

  const local = runResolvedStandardParityReplay(resolution);

  if (!dependencies.observeMapSurface) {
    return {
      schemaVersion: 1,
      kind: "standard-final-surface-parity",
      ok: false,
      status: "observation-unqualified",
      correlation,
      replay: local.identity,
      unresolvedLinks: ["controller.full-grid-observation"],
    };
  }
  const observation = await dependencies.observeMapSurface(correlation);
  const live = projectStandardLiveParityCapture(observation);
  const report = buildStandardParityReport({
    exact: resolution.exact,
    local,
    live,
  });

  return {
    schemaVersion: 1,
    kind: "standard-final-surface-parity",
    ok: report.state === "complete-pass",
    status: report.state,
    correlation,
    observation: observation.identity,
    report,
  };
}

/** Maps only a fully resolved, contradiction-free parity report to success. */
export function finalSurfaceParityExitCode(status: FinalSurfaceParityOutput["status"]): 0 | 2 {
  return status === "complete-pass" ? 0 : 2;
}

/**
 * Executes the CLI boundary. Acquisition or transport failures return one;
 * honest correlation/product blockers return two.
 */
export async function executeFinalSurfaceParityCommand(
  argv: string[],
  dependencyOverrides: Partial<FinalSurfaceParityCommandDependencies> = {}
): Promise<0 | 1 | 2> {
  const dependencies = { ...defaultDependencies, ...dependencyOverrides };
  try {
    const args = parseFinalSurfaceParityArgs(argv);
    if (args.help) {
      dependencies.stdout(usage);
      return 0;
    }
    const output = await runFinalSurfaceParity(args, dependencies);
    if (args.output) {
      dependencies.publish({ path: args.output, evidence: output });
    }
    dependencies.stdout(JSON.stringify(output, null, 2));
    return finalSurfaceParityExitCode(output.status);
  } catch (error) {
    dependencies.stderr(
      JSON.stringify(
        {
          schemaVersion: 1,
          kind: "standard-final-surface-parity",
          ok: false,
          status: "error",
          error: errorMessage(error),
        },
        null,
        2
      )
    );
    return 1;
  }
}

function requiredString(value: unknown, label: string): string {
  const string = nonEmptyString(value);
  if (string === undefined) throw new Error(`Studio Run in Game ${label} is missing`);
  return string;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordValue(value: unknown, key: string): Readonly<Record<string, unknown>> | undefined {
  return isRecord(value) && isRecord(value[key]) ? value[key] : undefined;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

if (import.meta.main) {
  process.exitCode = await executeFinalSurfaceParityCommand(process.argv.slice(2));
}
