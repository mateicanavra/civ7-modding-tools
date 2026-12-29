import { promises as fs } from "node:fs";
import * as path from "node:path";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { resourceFailure } from "../../resource-failure.js";
import { loadResourcePaths } from "../../resource-paths.js";

export default createOclifCommand({
  id: "data:slice",
  summary: "Copy files from manifest.txt into a destination folder (preserving paths).",
  description: `
Reads a manifest.txt (one absolute path per line) and copies those files from a given root into a destination folder,
preserving relative directory structure.
`,
  examples: [
    "<%= config.bin %> data slice ./out/<seed>/manifest.txt",
    "<%= config.bin %> data slice --profile default ./out/<seed>/manifest.txt --dest ./out/<seed>-slice",
  ],
  args: {
    manifest: Args.string({
      description: "Path to the manifest.txt written by crawl or explore",
      required: true,
    }),
  } as const,
  flags: {
    config: Flags.string({ description: "Path to config file", required: false }),
    profile: Flags.string({
      description: "Profile key from config",
      required: false,
      default: "default",
    }),
    root: Flags.string({
      description: "Root directory or single XML file used to create the manifest",
      required: false,
    }),
    dest: Flags.string({ description: "Override destination directory", required: false }),
  } as const,
  effect: ({ args, flags }) =>
    Effect.tryPromise({
      try: async () => {
        const paths = await loadResourcePaths(flags);
        const root = paths.resources(flags.root);
        const oneFile = (await fs.stat(root)).isFile();

        const manifestPath = paths.projectPath(args.manifest);
        const defaultDest = path.join(path.dirname(manifestPath), "slice");
        const dest = paths.projectPath(flags.dest || defaultDest);

        const manifestRaw = await fs.readFile(manifestPath, "utf8");
        const files = manifestRaw
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);

        const copies = files.map((source) => {
          const relative = path.relative(root, source);
          const outside =
            relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
          if (!path.isAbsolute(source) || (oneFile ? relative !== "" : !relative || outside)) {
            throw new Error(`Manifest source is outside the selected XML root: ${source}`);
          }
          return { source, output: path.join(dest, oneFile ? path.basename(root) : relative) };
        });

        await fs.mkdir(dest, { recursive: true });
        for (const { source, output } of copies) {
          await fs.mkdir(path.dirname(output), { recursive: true });
          await fs.copyFile(source, output);
        }
        ux.stdout(`Slice complete. Copied ${copies.length} files to: ${dest}`);
      },
      catch: (cause) => resourceFailure("slice", cause),
    }),
});
