import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type Git, subtreeFailure } from "./operations.js";
import { baseFlags } from "./subtree-flags.js";
import { subtreeWorkflows } from "./subtree-workflows.js";

export function subtreePull(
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
  const { pullSubtree } = subtreeWorkflows(git);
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
      squash: Flags.boolean({
        description: "Squash history when pulling",
        default: false,
        char: "S",
      }),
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
    } as const,
    effect: ({ args, flags }) =>
      Effect.tryPromise({
        try: async () => {
          const slug = args.slug;
          const prefix = domain === "mod" ? "mods/" + slug : slug;
          await pullSubtree({
            domain: domain,
            slug,
            prefix,
            branch: flags.branch,
            squash: flags.squash,
            allowDirty: flags.yes,
            autoUnshallow: flags.autoUnshallow,
            verbose: flags.verbose,
            logger: { log: ux.stdout },
          });
        },
        catch: (cause) => subtreeFailure(git, metadata.id, cause),
      }),
  });
}
