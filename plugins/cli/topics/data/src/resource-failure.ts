import { Errors } from "@oclif/core";
import { Data } from "effect";

export class ResourceFailure extends Data.TaggedError("ResourceFailure")<{
  readonly operation: "crawl" | "explore" | "render" | "slice" | "unzip" | "zip";
  readonly cause: unknown;
  readonly message: string;
}> {}

export function resourceFailure(operation: ResourceFailure["operation"], cause: unknown) {
  if (cause instanceof Errors.CLIError || (cause instanceof Error && "code" in cause)) return cause;
  return new ResourceFailure({
    operation,
    cause,
    message: cause instanceof Error ? cause.message : `Could not ${operation} Civ7 resources.`,
  });
}
