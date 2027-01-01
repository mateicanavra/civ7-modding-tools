import { defineCliTopicPlugin } from "@habitat-ai/sdk/plugins/cli";
import DataCrawl from "./commands/data/crawl.js";
import DataExplore from "./commands/data/explore.js";
import DataRender from "./commands/data/render.js";
import DataSlice from "./commands/data/slice.js";
import DataUnzip from "./commands/data/unzip.js";
import DataZip from "./commands/data/zip.js";
import { services } from "./services.js";
import type { XmlPlatform } from "./xml-sources.js";

export function dataTopic(platform: XmlPlatform) {
  return defineCliTopicPlugin({
    capability: "data",
    services,
    commands: [
      DataCrawl(platform),
      DataExplore(platform),
      DataRender,
      DataSlice(platform),
      DataUnzip,
      DataZip,
    ],
  });
}
