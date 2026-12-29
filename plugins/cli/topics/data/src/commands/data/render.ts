import { promises as fs } from "node:fs";
import * as path from "node:path";
import { renderSvg } from "@civ7/xml-graph";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { resourceFailure } from "../../resource-failure.js";
import { loadResourcePaths } from "../../resource-paths.js";

export default createOclifCommand({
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
    engine: Flags.string({
      description: "Graphviz engine",
      options: ["dot", "neato", "fdp", "sfdp", "circo", "twopi"],
      default: "dot",
    }),
    format: Flags.string({
      description: "Output format",
      options: ["svg"],
      default: "svg",
    }),
  } as const,
  effect: ({ args, flags }) =>
    Effect.tryPromise({
      try: async () => {
        // If user passes a seed instead of a path, resolve default paths
        const inputLooksLikeSeed = !args.input.endsWith(".dot") && !args.input.includes(path.sep);
        const seed = inputLooksLikeSeed ? args.input : undefined;
        const inputPath = seed
          ? path.join((await loadResourcePaths(flags)).graph(seed), "graph.dot")
          : path.resolve(process.cwd(), args.input);
        const outputPath = args.output
          ? path.resolve(process.cwd(), args.output)
          : path.resolve(path.dirname(inputPath), "graph.svg");

        const dot = await fs.readFile(inputPath, "utf8");
        const engine = flags.engine as "dot" | "neato" | "fdp" | "sfdp" | "circo" | "twopi";
        const svg = await renderSvg(dot, engine);

        await fs.mkdir(path.dirname(outputPath), { recursive: true });
        await fs.writeFile(outputPath, svg, "utf8");
        ux.stdout(`Rendered ${flags.format} written to: ${outputPath}`);
      },
      catch: (cause) => resourceFailure("render", cause),
    }),
});
