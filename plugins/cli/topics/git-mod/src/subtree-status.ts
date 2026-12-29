import { posix } from "node:path";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type Git, subtreeFailure } from "./operations.js";
import { gitTrace, subtreeWorkflows } from "./subtree-workflows.js";

export function subtreeStatus(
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
  const { logRemotePushConfig } = subtreeWorkflows(git);
  return createOclifCommand({
    ...metadata,
    enableJsonFlag: true,
    args: {
      slug: Args.string({
        description: domain === "mod" ? "Mod slug" : "Subtree slug",
        required: domain === "mod",
      }),
    },
    flags: {
      verbose: Flags.boolean({
        description: "Show underlying git commands",
        default: false,
        char: "v",
      }),
    } as const,
    effect: ({ args, flags }) =>
      Effect.tryPromise({
        try: async () => {
          const json = "json" in flags && flags.json === true;
          const slug = args.slug;
          const verbose = flags.verbose;
          if (domain === "mod") {
            if (!slug) throw new Error("Missing mod slug");

            const repoRoot = await git.getRepoRoot(gitTrace(flags.verbose && !json));
            if (!repoRoot) ux.error("Not inside a Git repository.", { exit: 1 });
            const modsPrefix = posix.join("mods", slug);

            // JSON reports the current match for the saved URL. Text describes the saved name.
            if (json) {
              const url = (await git.getSubtreeConfig(domain, slug))?.repoUrl;
              const remoteName = url ? ((await git.findRemoteByUrl(url)) ?? undefined) : undefined;
              const config = remoteName ? await git.getRemotePushConfig(remoteName) : undefined;
              return { repoRoot, modsPrefix, remoteName, config };
            }

            ux.stdout(`Repo root: ${repoRoot}`);
            ux.stdout(`Subtree prefix: ${modsPrefix}`);
          }

          const remoteName = slug
            ? ((await git.getSubtreeConfig(domain, slug))?.remoteName ?? undefined)
            : undefined;
          if (json) {
            const config = remoteName ? await git.getRemotePushConfig(remoteName) : undefined;
            return { remoteName, config };
          }

          if (remoteName) {
            await logRemotePushConfig(remoteName, { logger: { log: ux.stdout }, verbose });
          }
        },
        catch: (cause) => subtreeFailure(git, metadata.id, cause),
      }),
  });
}
