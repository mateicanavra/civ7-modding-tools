import { defineEntrypoint } from "@habitat-ai/sdk/app";
import { deriveRuntimeArtifacts } from "@habitat-ai/sdk/runtime/derivation";
import { app } from "./mapgen-studio.app.js";
import { processes } from "./runtime/processes.js";
import { local } from "./runtime/profiles/local.js";

const entrypoint = defineEntrypoint({
  id: "mapgen-studio.web",
  app,
  profile: local,
  process: processes.web,
  identity: {
    app: app.id,
    process: "web",
    entrypoint: "mapgen-studio.web",
    deployment: "local",
    source: "web",
  },
});

export async function editorModule() {
  const artifacts = deriveRuntimeArtifacts({ entrypoint, profileId: local.id });
  const routes = artifacts.webRouteModuleTable.entries();
  if (routes.length !== 1 || routes[0]?.ref.path !== "/")
    throw new Error("Expected one Studio editor route.");
  const target = await routes[0].load();
  if (typeof target !== "string") throw new Error("Missing editor module specifier.");
  return target;
}
