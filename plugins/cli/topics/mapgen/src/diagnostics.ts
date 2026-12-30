import type * as Diagnostics from "@civ7/mapgen-diagnostics";
import { Errors } from "@oclif/core";
import { Data } from "effect";

export interface DiagnosticFiles {
  readonly createDiagnosticDumpAdapters: typeof Diagnostics.createDiagnosticDumpAdapters;
  readonly diffPathVizRuns: typeof Diagnostics.diffPathVizRuns;
  readonly readPathVizManifest: typeof Diagnostics.readPathVizManifest;
  readonly readDumpTrace: typeof Diagnostics.readDumpTrace;
  readonly readConfig: (path: string) => Readonly<{ value: unknown; sha256: string }>;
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
