import { defineWebAppPlugin } from "@habitat-ai/sdk/plugins/web";

/** Declare the editor route without loading DOM-dependent code during host configuration. */
export const studio = defineWebAppPlugin.factory()({
  capability: "mapgen-studio",
  routes: [{ id: "editor", path: "/", module: async () => "@civ7/web-mapgen-studio/browser" }],
});
