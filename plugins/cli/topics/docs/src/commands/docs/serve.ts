import { once } from "node:events";
import { existsSync, realpathSync, statSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { findProjectRoot, stageResourceFiles } from "@civ7/plugin-files";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Errors, Flags, ux } from "@oclif/core";
import { Data, Effect } from "effect";
import openBrowser from "open";
import { startDocsifyPreview } from "../../docsify-preview.js";

export class DocsPreviewFailure extends Data.TaggedError("DocsPreviewFailure")<{
  readonly engine: string;
  readonly cause: unknown;
  readonly message: string;
}> {}

export default createOclifCommand({
  id: "docs:serve",
  summary: "Preview the Mintlify site or the Docsify project reader.",
  description: `Paths are relative to the workspace root. Mintlify and custom reference sites
  use local resources when available. The project reader in docs/ never syncs game data.`,
  examples: [
    "<%= config.bin %> docs serve",
    "<%= config.bin %> docs serve --port 4000",
    "<%= config.bin %> docs serve --siteDir ./apps/docs --no-open",
    "<%= config.bin %> docs serve --engine docsify",
  ],
  args: {},
  flags: {
    siteDir: Flags.string({
      description: "Path to docs directory (Mintlify: apps/docs, Docsify: docs)",
      required: false,
    }),
    engine: Flags.string({
      description: "Docs engine to serve",
      options: ["mint", "docsify"],
      default: "mint",
    }),
    port: Flags.integer({ description: "Port to serve on", default: 4000, min: 1, max: 65535 }),
    host: Flags.string({
      description: "Host/interface to bind (docsify only)",
      default: "127.0.0.1",
    }),
    open: Flags.boolean({
      description: "Open the server URL in your default browser",
      default: true,
      allowNo: true,
    }),
    skipSync: Flags.boolean({
      description: "Skip syncing documentation resources before serving",
      default: false,
    }),
  } as const,
  effect: ({ flags }) =>
    Effect.tryPromise({
      try: async (signal) => {
        const projectRoot = findProjectRoot(process.cwd());
        const docsify = flags.engine === "docsify";
        const siteRoot = path.resolve(
          projectRoot,
          flags.siteDir || (docsify ? "docs" : "apps/docs")
        );
        const entry = docsify ? "index.html" : "docs.json";
        if (!statSync(siteRoot, { throwIfNoEntry: false })?.isDirectory()) {
          ux.error(`Docs site directory not found: ${siteRoot}`);
        }
        if (!statSync(path.join(siteRoot, entry), { throwIfNoEntry: false })?.isFile()) {
          ux.error(`Missing ${entry} in ${siteRoot}`);
        }

        const projectDocs = path.join(projectRoot, "docs");
        const isProjectReader =
          docsify &&
          existsSync(projectDocs) &&
          realpathSync(siteRoot) === realpathSync(projectDocs);
        if (!flags.skipSync && !isProjectReader) {
          const source = await stageResourceFiles({
            projectRoot,
            siteRoot,
            source: path.join(projectRoot, ".civ7/outputs/resources"),
            archive: path.join(projectRoot, ".civ7/outputs/archives/civ7-official-resources.zip"),
            publicDir: path.join(siteRoot, docsify ? "" : "public", "civ7-official"),
          });
          ux.stdout(
            source === "missing"
              ? "No local documentation resources found."
              : `Prepared resources from ${source}.`
          );
        }

        if (process.env.CI) {
          ux.stdout(`Prepared ${siteRoot}; preview server not started in CI.`);
          return;
        }
        const open = flags.open && process.stdout.isTTY;

        if (docsify) {
          const { url, server } = await startDocsifyPreview(siteRoot, flags.host, flags.port);
          ux.stdout(`Serving Docsify from ${siteRoot} at ${url}`);
          if (open) void openBrowser(url).catch(() => ux.warn(`Open ${url} in your browser.`));
          try {
            await once(server, "close", { signal });
          } finally {
            if (server.listening) server.close();
          }
          return;
        }
        ux.stdout(`Starting Mintlify in ${siteRoot}`);
        const args = [
          fileURLToPath(import.meta.resolve("mintlify/index.js")),
          "dev",
          "-p",
          String(flags.port),
          ...(open ? [] : ["--no-open"]),
        ];
        const proc = Bun.spawn({
          signal,
          cmd: ["node", ...args],
          cwd: siteRoot,
          stdin: "inherit",
          stdout: "inherit",
          stderr: "inherit",
        });
        const exit = await proc.exited;
        if (exit !== 0) ux.error(`Docs preview exited with code ${exit}.`, { exit });
      },
      catch: (cause) => {
        if (cause instanceof Errors.CLIError || (cause instanceof Error && "code" in cause))
          return cause;
        return new DocsPreviewFailure({
          engine: flags.engine,
          cause,
          message:
            cause instanceof Error ? cause.message : `Could not serve the ${flags.engine} preview.`,
        });
      },
    }),
});
