import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import type { BrowserRunRequest } from "@/browser-runner/protocol";
import { TEST_BROWSER_RUN_INITIAL_SETUP } from "../setup.js";

// The catalog is a source export. Bun resolves the TypeScript workspace graph;
// the Node Stagehand process receives only the authored JSON input.
const earthlike = standardMapConfigs.find((config) => config.id === "swooper-earthlike");
if (!earthlike) throw new Error("Missing Earthlike preset");
const request: BrowserRunRequest = {
  type: "run.start",
  recipeId: "standard",
  runToken: "river-density",
  generation: 1,
  initialSetup: TEST_BROWSER_RUN_INITIAL_SETUP,
  pipelineConfig: earthlike.config,
};
process.stdout.write(JSON.stringify(request));
