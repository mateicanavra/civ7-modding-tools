import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type Git, subtreeFailure } from "./operations.js";

import { gitTrace } from "./subtree-workflows.js";

export function subtreeRemoveConfig(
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
  return createOclifCommand({
    ...metadata,
    args: {
      slug: Args.string({ description: "Subtree slug", required: false }),
    } as const,
    flags: {
      repoUrl: Flags.string({ description: "Repository URL to match" }),
      verbose: Flags.boolean({
        description: "Show underlying git commands",
        default: false,
        char: "v",
      }),
    } as const,
    effect: ({ args, flags }) =>
      Effect.tryPromise({
        try: async () => {
          const { slug } = args;
          const { repoUrl } = flags;
          if (!slug && !repoUrl) {
            throw new Error("Provide a slug or --repoUrl to remove.");
          }
          const removed = await git.removeSubtreeConfig(domain, {
            slug,
            repoUrl,
            ...gitTrace(flags.verbose),
          });
          if (!removed) {
            ux.stdout("No matching config entry found.");
            return;
          }
          ux.stdout(`Removed config for ${removed}.`);
        },
        catch: (cause) => subtreeFailure(git, metadata.id, cause),
      }),
  });
}
