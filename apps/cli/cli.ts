import { createOclifSourceBundle } from "@habitat-ai/cli/host";
import { defineEntrypoint } from "@habitat-ai/sdk/app";
import { deriveRuntimeArtifacts } from "@habitat-ai/sdk/runtime/derivation";
import { app } from "./civ7.app.js";
import { processes } from "./runtime/processes.js";
import { local } from "./runtime/profiles/local.js";

export const entrypoint = defineEntrypoint({
  id: "civ7.cli",
  app,
  profile: local,
  process: processes.cli,
  identity: {
    app: app.id,
    process: "cli",
    entrypoint: "civ7.cli",
    deployment: "local",
    source: "cli",
  },
});
export const artifacts = deriveRuntimeArtifacts({ entrypoint, profileId: local.id });
export const sourceBundle = createOclifSourceBundle(artifacts);
export const COMMANDS = sourceBundle.COMMANDS;
export { FINALLY_HOOK } from "@habitat-ai/cli/host";
