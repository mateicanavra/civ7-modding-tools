import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect, FileSystem, Path } from "effect";
import { resourceFailure } from "../../resource-failure.js";
import { loadResourcePaths } from "../../resource-paths.js";
import { publishXml } from "../../xml-output.js";
import { type XmlPlatform, xmlFailure } from "../../xml-sources.js";

export default function slice(platform: XmlPlatform) {
  return createOclifCommand({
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
      Effect.gen(function* () {
        const paths = yield* Effect.tryPromise(() => loadResourcePaths(flags));
        const root = paths.resources(flags.root);
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const manifestPath = paths.projectPath(args.manifest);
        const dest = paths.projectPath(
          flags.dest || path.join(path.dirname(manifestPath), "slice")
        );
        const selected = yield* fs.realPath(root);
        const oneFile = (yield* fs.stat(selected)).type === "File";
        const manifest = yield* fs.readFileString(manifestPath);
        const copies = [];
        for (const line of manifest.split(/\r?\n/)) {
          const file = line.trim();
          if (!file) continue;
          const outside = () =>
            resourceFailure(
              "slice",
              new Error(`Manifest source is outside the selected XML root: ${file}`)
            );
          if (!path.isAbsolute(file)) return yield* Effect.fail(outside());
          const source = yield* fs.realPath(file);
          const relative = path.relative(selected, source);
          if (
            oneFile
              ? relative !== ""
              : !relative ||
                relative === ".." ||
                relative.startsWith(`..${path.sep}`) ||
                path.isAbsolute(relative)
          )
            return yield* Effect.fail(outside());
          if ((yield* fs.stat(source)).type !== "File")
            return yield* Effect.fail(
              resourceFailure("slice", new Error(`Expected a manifest file: ${file}`))
            );
          copies.push({ source, name: oneFile ? path.basename(root) : relative });
        }
        yield* publishXml("slice", dest, copies);
        ux.stdout(`Slice complete. Copied ${copies.length} files to: ${dest}`);
      }).pipe(
        Effect.mapError((error) => xmlFailure("slice", error)),
        Effect.provide(platform)
      ),
  });
}
