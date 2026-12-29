import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type Git, subtreeFailure } from "./operations.js";
import { baseFlags } from "./subtree-flags.js";
import { subtreeWorkflows } from "./subtree-workflows.js";

export function subtreeConfigRemote(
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
  const { configureRemote } = subtreeWorkflows(git);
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
    } as const,
    effect: ({ args, flags }) =>
      Effect.tryPromise({
        try: async () => {
          const slug = args.slug;
          await configureRemote({
            domain: domain,
            slug,
            repoUrl: flags.repoUrl,
            branch: flags.branch,
            verbose: flags.verbose,
            logger: { log: ux.stdout },
          });
        },
        catch: (cause) => subtreeFailure(git, metadata.id, cause),
      }),
  });
}
