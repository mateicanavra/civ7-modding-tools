import { Errors } from "@oclif/core";
import { Cause, Data, PlatformError } from "effect";

export class ResourceFailure extends Data.TaggedError("ResourceFailure")<{
  readonly operation: "crawl" | "explore" | "render" | "slice" | "unzip" | "zip";
  readonly cause: unknown;
  readonly message: string;
}> {}

export function resourceFailure(operation: ResourceFailure["operation"], error: unknown) {
  if (error instanceof ResourceFailure) return error;
  // Preserve the native error code and failing path at the CLI boundary.
  const original = PlatformError.isPlatformError(error)
    ? error.reason.cause
    : Cause.isUnknownError(error)
      ? error.cause
      : error;
  const cause = original instanceof Error ? original : error;
  if (cause instanceof Errors.CLIError || (cause instanceof Error && "code" in cause)) return cause;
  return new ResourceFailure({
    operation,
    cause,
    message: cause instanceof Error ? cause.message : `Could not ${operation} Civ7 resources.`,
  });
}
