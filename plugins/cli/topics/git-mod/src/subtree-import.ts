import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type Git, subtreeFailure } from "./operations.js";
import { baseFlags } from "./subtree-flags.js";
import { subtreeWorkflows } from "./subtree-workflows.js";

export function subtreeImport(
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
  const { importSubtree } = subtreeWorkflows(git);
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
      repoUrl: Flags.string({
        description: "Git repository URL",
        char: "u",
        required: true,
      }),
      squash: Flags.boolean({
        description: "Squash history when importing",
        default: false,
        char: "S",
      }),
      yes: Flags.boolean({
        description: "Allow a dirty working tree. The target must still be absent.",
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
          await importSubtree({
            domain,
            slug,
            prefix,
            repoUrl: flags.repoUrl,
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
