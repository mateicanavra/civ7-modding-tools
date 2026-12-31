import { defineEntrypoint } from "@habitat-ai/sdk/app";
import { deriveRuntimeArtifacts } from "@habitat-ai/sdk/runtime/derivation";
import { app } from "./civ7-atlas.app.js";
import { processes } from "./runtime/processes.js";
import { local } from "./runtime/profiles/local.js";

const entrypoint = defineEntrypoint({
  id: "civ7-atlas.web",
  app,
  profile: local,
  process: processes.web,
  identity: {
    app: app.id,
    process: "web",
    entrypoint: "civ7-atlas.web",
    deployment: "local",
    source: "web",
  },
});

export async function readerModule() {
  const artifacts = deriveRuntimeArtifacts({ entrypoint, profileId: local.id });
  const routes = artifacts.webRouteModuleTable.entries();
  if (routes.length !== 1 || routes[0]?.ref.path !== "/")
    throw new Error("Expected one Atlas reader route.");
  const target = await routes[0].load();
  if (typeof target !== "string") throw new Error("Missing reader module specifier.");
  return target;
}
