import { crawlGraph, graphToDot, graphToJson } from "@civ7/xml-graph";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { resourceFailure } from "../../resource-failure.js";
import { type DataPlatform, loadResourcePaths } from "../../resource-paths.js";
import { graphFiles, publishXml } from "../../xml-output.js";
import { xmlInput } from "../../xml-sources.js";

export default function crawl(platform: DataPlatform) {
  return createOclifCommand({
    id: "data:crawl",
    summary: "Crawl Civ XML resources and output a dependency graph + manifest",
    description: `
Given a root folder (or single XML file) and a seed (e.g., LEADER_*, TRAIT_*, or Table:ID),
this command builds an in-memory index of Civ-style XML and performs a breadth-first crawl
to discover related rows. It writes a graph (JSON + DOT) and a manifest of XML files.
`,
    examples: [
      "<%= config.bin %> data crawl LEADER_AMANITORE",
      "<%= config.bin %> data crawl Traits:TRAIT_SOME_TRAIT --profile default",
      "<%= config.bin %> data crawl LEADER_AMANITORE ./out/genghis",
    ],
    args: {
      seed: Args.string({
        description:
          "Seed identifier: either Table:ID or an ID with a known prefix (e.g., LEADER_*)",
        required: true,
      }),
      outDir: Args.string({
        description: "Output directory (default: configured graph directory for this seed)",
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
      root: Flags.string({
        description: "Override root folder (XML dir) if not using config",
        required: false,
      }),
    } as const,
    effect: ({ args, flags }) =>
      Effect.gen(function* () {
        const paths = yield* loadResourcePaths(flags);
        const root = paths.resources(flags.root);
        const seed = args.seed;
        const { sources, describeSource } = yield* xmlInput("crawl", root);
        const outDir = paths.graph(seed, args.outDir);
        const { graph, manifestFiles } = yield* Effect.tryPromise(() =>
          crawlGraph(sources, seed, ux.stdout)
        );
        yield* publishXml(
          "crawl",
          outDir,
          graphFiles({
            json: graphToJson(graph),
            dot: graphToDot(graph, describeSource),
            manifestFiles,
          })
        );
        ux.stdout(`Graph + manifest written to: ${outDir}`);
      }).pipe(
        Effect.mapError((error) => resourceFailure("crawl", error)),
        Effect.provide(platform)
      ),
  });
}
