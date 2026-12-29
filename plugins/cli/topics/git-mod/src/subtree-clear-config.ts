import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type Git, subtreeFailure } from "./operations.js";

import { gitTrace } from "./subtree-workflows.js";

export function subtreeClearConfig(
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
    args: {},
    flags: {
      verbose: Flags.boolean({
        description: "Show underlying git commands",
        default: false,
        char: "v",
      }),
    } as const,
    effect: ({ flags }) =>
      Effect.tryPromise({
        try: async () => {
          const configs = await git.clearSubtreeConfigs(domain, gitTrace(flags.verbose));
          if (configs.length === 0) {
            ux.stdout("No stored config entries to clear.");
            return;
          }
          ux.stdout(`Cleared ${configs.length} config entr${configs.length === 1 ? "y" : "ies"}.`);
        },
        catch: (cause) => subtreeFailure(git, metadata.id, cause),
      }),
  });
}
