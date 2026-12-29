import * as crawler from "../crawler";
import type { Graph, XmlSources } from "../types";

export interface CrawlGraphResult {
  graph: Graph;
  manifestFiles: string[];
}

export async function crawlGraph(
  sources: XmlSources,
  seed: string,
  log: (msg: string) => void = () => {}
): Promise<CrawlGraphResult> {
  try {
    log(`parsing seed ${seed}`);
    const parsed = crawler.parseSeed(seed);
    if (!parsed) throw new Error(`Could not parse seed: ${seed}`);
    log("indexing XML");
    const idx = await crawler.buildIndexFromXml(sources);
    log(`crawling graph for ${seed}`);
    return crawler.crawl(idx, parsed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const message = `crawlGraph failed: ${msg}`;
    log(message);
    throw new Error(message, { cause: err });
  }
}
