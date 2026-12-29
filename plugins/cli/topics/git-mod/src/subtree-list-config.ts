import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type Git, subtreeFailure } from "./operations.js";

import { gitTrace } from "./subtree-workflows.js";

export function subtreeListConfig(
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
    enableJsonFlag: true,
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
          const json = "json" in flags && flags.json === true;
          const configs = await git.listSubtreeConfigs(domain, gitTrace(flags.verbose && !json));
          if (json) {
            return configs;
          }
          if (configs.length === 0) {
            ux.stdout("No stored config entries.");
            return;
          }
          for (const cfg of configs) {
            ux.stdout(
              `${cfg.slug}: ${cfg.repoUrl ?? "(no repoUrl)"} branch=${cfg.branch ?? "(none)"}`
            );
          }
        },
        catch: (cause) => subtreeFailure(git, metadata.id, cause),
      }),
  });
}
