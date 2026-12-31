import { defineWebAppPlugin } from "@habitat-ai/sdk/plugins/web";

/** Keep the reader and its DOM dependencies behind the selected browser route. */
export const atlas = defineWebAppPlugin.factory()({
  capability: "civ7-atlas",
  routes: [{ id: "reader", path: "/", module: async () => "@civ7/web-civ7-atlas/browser" }],
});
