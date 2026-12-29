import { Errors } from "@oclif/core";
import type * as Diagnostics from "@swooper/mapgen-diagnostics";
import { Data } from "effect";

export interface DiagnosticFiles {
  readonly createDiagnosticDumpAdapters: typeof Diagnostics.createDiagnosticDumpAdapters;
  readonly diffPathVizRuns: typeof Diagnostics.diffPathVizRuns;
  readonly readPathVizManifest: typeof Diagnostics.readPathVizManifest;
  readonly readTraceEvents: typeof Diagnostics.readTraceEvents;
  readonly readConfig: (path: string) => unknown;
}

export class DiagnosticFailure extends Data.TaggedError("DiagnosticFailure")<{
  readonly operation: "diff" | "dump" | "list" | "trace";
  readonly cause: unknown;
  readonly message: string;
}> {}

export function diagnosticFailure(operation: DiagnosticFailure["operation"], cause: unknown) {
  if (cause instanceof Errors.CLIError || (cause instanceof Error && "code" in cause)) return cause;
  return new DiagnosticFailure({
    operation,
    cause,
    message: cause instanceof Error ? cause.message : `Could not ${operation} MapGen diagnostics.`,
  });
}
