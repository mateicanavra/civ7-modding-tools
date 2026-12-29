import { defineCliTopicPlugin } from "@habitat-ai/sdk/plugins/cli";
import DataCrawl from "./commands/data/crawl.js";
import DataExplore from "./commands/data/explore.js";
import DataRender from "./commands/data/render.js";
import DataSlice from "./commands/data/slice.js";
import DataUnzip from "./commands/data/unzip.js";
import DataZip from "./commands/data/zip.js";
import { services } from "./services.js";
export const dataTopic = defineCliTopicPlugin({
  capability: "data",
  services,
  commands: [DataCrawl, DataExplore, DataRender, DataSlice, DataUnzip, DataZip],
});
