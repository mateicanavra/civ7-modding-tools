import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type Git, subtreeFailure } from "./operations.js";
import { baseFlags } from "./subtree-flags.js";
import { subtreeWorkflows } from "./subtree-workflows.js";

export function subtreePush(
  git: Git,
  {
    domain,
    ...metadata
  }: {
    domain: "git" | "mod";
    id: string;
    summary: string;
    description?: string;
    aliases?: string[];
  }
) {
  const { pushSubtree } = subtreeWorkflows(git);
  return createOclifCommand({
    ...metadata,
    args: {
      slug: Args.string({
        description: domain === "mod" ? "Mod slug" : "Subtree slug",
        required: true,
      }),
    },
    flags: {
      ...baseFlags,
      yes: Flags.boolean({
        description: "Assume yes to safety prompts",
        default: false,
        char: "y",
      }),
      autoUnshallow: Flags.boolean({
        description: "Automatically unshallow the repo if needed",
        default: undefined,
        char: "U",
      }),
      autoFastForwardTrunk: Flags.boolean({
        description: "After push, attempt to fast-forward the remote trunk branch",
        default: false,
        char: "f",
      }),
      trunk: Flags.string({
        description: "Override trunk branch name",
        char: "t",
      }),
    } as const,
    effect: ({ args, flags }) =>
      Effect.tryPromise({
        try: async () => {
          const slug = args.slug;
          const prefix = domain === "mod" ? "mods/" + slug : slug;
          await pushSubtree({
            domain: domain,
            slug,
            prefix,
            branch: flags.branch,
            allowDirty: flags.yes,
            autoUnshallow: flags.autoUnshallow,
            autoFastForwardTrunk: flags.autoFastForwardTrunk,
            trunk: flags.trunk,
            verbose: flags.verbose,
            logger: { log: ux.stdout },
          });
        },
        catch: (cause) => subtreeFailure(git, metadata.id, cause),
      }),
  });
}
