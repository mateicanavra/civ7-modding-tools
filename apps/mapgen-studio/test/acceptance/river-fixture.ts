import { mapCatalog } from "@civ7/mapgen-catalog";
import type { BrowserRunRequest } from "@/browser-runner/protocol";
import { TEST_BROWSER_RUN_INITIAL_SETUP } from "../setup.js";

const earthlike = mapCatalog.choice("swooper-earthlike");
const request: BrowserRunRequest = {
  type: "run.start",
  canonicalConfig: earthlike,
  runToken: "river-density",
  generation: 1,
  initialSetup: TEST_BROWSER_RUN_INITIAL_SETUP,
};
process.stdout.write(JSON.stringify(request));
