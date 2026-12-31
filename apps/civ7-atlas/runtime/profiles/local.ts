import { defineRuntimeProfile } from "@habitat-ai/sdk/runtime/profiles";
import { harnessId } from "../processes.js";

export const local = defineRuntimeProfile({
  id: "local",
  providers: [],
  configSources: [],
  harnesses: [harnessId],
});
