import type * as GitOperations from "@civ7/plugin-git";
import type * as Mods from "@civ7/plugin-mods";
import { Errors } from "@oclif/core";
import { Data } from "effect";

export type Git = typeof GitOperations;
export interface LocalMods {
  readonly listMods: typeof Mods.listMods;
  readonly resolveModsDir: typeof Mods.resolveModsDir;
  readonly deployMod: typeof Mods.deployMod;
}

export class SubtreeFailure extends Data.TaggedError("SubtreeFailure")<{
  readonly command: string;
  readonly cause: unknown;
  readonly message: string;
}> {}

export function subtreeFailure(git: Git, command: SubtreeFailure["command"], cause: unknown) {
  if (
    cause instanceof git.GitError ||
    cause instanceof Errors.CLIError ||
    (cause instanceof Error && "code" in cause)
  )
    return cause;
  return new SubtreeFailure({
    command,
    cause,
    message: cause instanceof Error ? cause.message : `Could not complete ${command}.`,
  });
}

export class LocalModsFailure extends Data.TaggedError("LocalModsFailure")<{
  readonly operation: "deploy" | "list";
  readonly cause: unknown;
  readonly message: string;
}> {}

export function localModsFailure(operation: LocalModsFailure["operation"], cause: unknown) {
  if (cause instanceof Errors.CLIError || (cause instanceof Error && "code" in cause)) return cause;
  return new LocalModsFailure({
    operation,
    cause,
    message: cause instanceof Error ? cause.message : `Could not ${operation} local mods.`,
  });
}
