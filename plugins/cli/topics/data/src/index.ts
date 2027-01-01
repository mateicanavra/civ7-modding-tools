import { defineCliTopicPlugin } from "@habitat-ai/sdk/plugins/cli";
import DataCrawl from "./commands/data/crawl.js";
import DataExplore from "./commands/data/explore.js";
import DataRender from "./commands/data/render.js";
import DataSlice from "./commands/data/slice.js";
import DataUnzip from "./commands/data/unzip.js";
import DataZip from "./commands/data/zip.js";
import type { DataPlatform } from "./resource-paths.js";
import { services } from "./services.js";

export function dataTopic(platform: DataPlatform) {
  return defineCliTopicPlugin({
    capability: "data",
    services,
    commands: [
      DataCrawl(platform),
      DataExplore(platform),
      DataRender(platform),
      DataSlice(platform),
      DataUnzip(platform),
      DataZip(platform),
    ],
  });
}
