import { graphToDot, graphToJson } from "../graph";
import { renderSvg } from "../render";
import type { DescribeSource, XmlSources } from "../types";
import { buildGraphViewerHtml } from "../viewer";
import { CrawlGraphResult, crawlGraph } from "./crawl";

export interface ExploreGraphOptions {
  sources: XmlSources;
  describeSource?: DescribeSource;
  seed: string;
  engine?: "dot" | "neato" | "fdp" | "sfdp" | "circo" | "twopi";
  emitHtml?: boolean;
  log?: (msg: string) => void;
}

export interface ExploreGraphResult extends CrawlGraphResult {
  dot: string;
  json: ReturnType<typeof graphToJson>;
  svg: string;
  html?: string;
}

export async function exploreGraph(opts: ExploreGraphOptions): Promise<ExploreGraphResult> {
  const { sources, seed, engine = "dot", emitHtml, log = () => {} } = opts;
  try {
    const { graph, manifestFiles } = await crawlGraph(sources, seed, log);
    log("converting graph to DOT");
    const dot = graphToDot(graph, opts.describeSource);
    log(`rendering SVG with engine: ${engine}`);
    const svg = await renderSvg(dot, engine);
    const json = graphToJson(graph);
    const html = emitHtml ? buildGraphViewerHtml({ title: `${seed} — Graph`, svg }) : undefined;
    return { graph, manifestFiles, dot, json, svg, html };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const message = `exploreGraph failed: ${msg}`;
    log(message);
    throw new Error(message, { cause: err });
  }
}
