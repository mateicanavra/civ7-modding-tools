import * as fssync from "node:fs";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { crawlGraph, graphToDot, graphToJson } from "@civ7/xml-graph";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { resourceFailure } from "../../resource-failure.js";
import { loadResourcePaths } from "../../resource-paths.js";
import { localSourceLinks, readXmlSources } from "../../xml-sources.js";

export default createOclifCommand({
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
      description: "Seed identifier: either Table:ID or an ID with a known prefix (e.g., LEADER_*)",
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
    Effect.tryPromise({
      try: async () => {
        const paths = await loadResourcePaths(flags);
        const root = paths.resources(flags.root);
        if (!fssync.existsSync(root)) {
          ux.error(`Root path not found: ${root}`);
        }

        const seed = args.seed;
        const describeSource = localSourceLinks(process.cwd());
        const outDir = paths.graph(seed, args.outDir);

        const { graph, manifestFiles } = await crawlGraph(readXmlSources(root), seed, ux.stdout);

        await fs.mkdir(outDir, { recursive: true });
        await fs.writeFile(
          path.join(outDir, "graph.json"),
          JSON.stringify(graphToJson(graph), null, 2),
          "utf8"
        );
        await fs.writeFile(
          path.join(outDir, "graph.dot"),
          graphToDot(graph, describeSource),
          "utf8"
        );
        await fs.writeFile(path.join(outDir, "manifest.txt"), manifestFiles.join("\n"), "utf8");

        ux.stdout(`Graph + manifest written to: ${outDir}`);
      },
      catch: (cause) => resourceFailure("crawl", cause),
    }),
});
