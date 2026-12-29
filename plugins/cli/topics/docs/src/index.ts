import { defineCliTopicPlugin } from "@habitat-ai/sdk/plugins/cli";
import DocsServe from "./commands/docs/serve.js";
import { services } from "./services.js";
export const docsTopic = defineCliTopicPlugin({
  capability: "docs",
  services,
  commands: [DocsServe],
});
