import { renderSvg } from "@civ7/xml-graph";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect, FileSystem, Path } from "effect";
import { resourceFailure } from "../../resource-failure.js";
import { type DataPlatform, loadResourcePaths } from "../../resource-paths.js";
import { publishXml } from "../../xml-output.js";

export default function render(platform: DataPlatform) {
  return createOclifCommand({
    id: "data:render",
    summary: "Render a Graphviz DOT file to an SVG (no external deps).",
    description: `
Renders a Graphviz DOT file to SVG using a WebAssembly Graphviz engine.
`,
    examples: ["<%= config.bin %> data render ./out/graph.dot ./out/graph.svg"],
    args: {
      input: Args.string({
        description: "Seed in the configured graph directory, or a path to a DOT file",
        required: true,
      }),
      output: Args.string({
        description: "Path to output SVG (default: graph.svg beside the DOT file)",
        required: false,
      }),
    } as const,
    flags: {
      config: Flags.string({ description: "Path to config file", required: false }),
      profile: Flags.string({
        description: "Profile key from config",
        required: false,
        default: "default",
      }),
      engine: Flags.option({
        description: "Graphviz engine",
        options: ["dot", "neato", "fdp", "sfdp", "circo", "twopi"] as const,
        default: "dot",
      })(),
      format: Flags.string({
        description: "Output format",
        options: ["svg"],
        default: "svg",
      }),
    } as const,
    effect: ({ args, flags }) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const inputLooksLikeSeed = !args.input.endsWith(".dot") && !args.input.includes(path.sep);
        const seed = inputLooksLikeSeed ? args.input : undefined;
        const inputPath = seed
          ? path.join((yield* loadResourcePaths(flags)).graph(seed), "graph.dot")
          : path.resolve(process.cwd(), args.input);
        const outputPath = args.output
          ? path.resolve(process.cwd(), args.output)
          : path.resolve(path.dirname(inputPath), "graph.svg");

        const dot = yield* fs.readFileString(inputPath);
        const svg = yield* Effect.tryPromise(() => renderSvg(dot, flags.engine));
        // Keep the caller's alias for display. Replace the named SVG at its destination.
        const parent = path.dirname(outputPath);
        yield* fs.makeDirectory(parent, { recursive: true });
        const destination = yield* fs.realPath(outputPath).pipe(
          Effect.catchIf(
            (error) => error.reason._tag === "NotFound",
            () =>
              fs
                .realPath(parent)
                .pipe(Effect.map((dir) => path.join(dir, path.basename(outputPath))))
          )
        );
        yield* publishXml("render", path.dirname(destination), [
          { name: path.basename(destination), text: svg },
        ]);
        ux.stdout(`Rendered ${flags.format} written to: ${outputPath}`);
      }).pipe(
        Effect.mapError((error) => resourceFailure("render", error)),
        Effect.provide(platform)
      ),
  });
}
