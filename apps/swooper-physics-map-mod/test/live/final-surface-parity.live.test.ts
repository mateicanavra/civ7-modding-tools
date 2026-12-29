#!/usr/bin/env bun

import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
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
  evidenceFile: string;
  manifest: string;
  output?: string;
  help: boolean;
};
export type FinalSurfaceParityArgs = Readonly<ParsedOptions>;
const usage = `Usage:
 nx run swooper-physics-mod:verify:final-surface-parity -- --evidence-file <saved-operation.json> --manifest <generation-manifest.json> [--output <path>]

Replay a completed, archived Run snapshot against its generation manifest offline.
A public receipt alone is insufficient. Without a separate full-grid observation,
a successful replay reports observation-unqualified and exits with code 2.`;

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
    const [option] = key.split("=", 1);
    if (option === "--request-id" || option === "--diagnostics-id") {
      throw new Error(
        `${option} is retired. Supply --evidence-file and --manifest for offline replay.`
      );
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
      case "--output":
        args.output = value;
        break;
      default:
        throw new Error("Unknown argument: " + key);
    }
  }
  if (!args.help && (!args.evidenceFile || !args.manifest))
    throw new Error("--evidence-file and --manifest are required.");
  return args;
}

/** Read only explicit local paths. Archived completion is independent of current Run status. */
export async function loadFinalSurfaceParityEvidence(
  args: FinalSurfaceParityArgs
): Promise<FinalSurfaceParityEvidence> {
  const snapshot: unknown = JSON.parse(readFileSync(args.evidenceFile, "utf8"));
  const manifest = await readStudioRunGenerationManifest(args.manifest);
  return extractFinalSurfaceParityEvidence(snapshot, manifest);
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

/** Replay the archive and compare it only when an independent observation is supplied. */
async function runFinalSurfaceParity(
  args: FinalSurfaceParityArgs,
  dependencies: Pick<FinalSurfaceParityCommandDependencies, "observeMapSurface">
): Promise<FinalSurfaceParityOutput> {
  const evidence = await loadFinalSurfaceParityEvidence(args);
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
 * Invalid arguments or unreadable evidence return one. Unresolved correlation,
 * missing observation or a failed comparison returns two.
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
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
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
