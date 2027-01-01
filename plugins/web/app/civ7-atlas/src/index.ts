import { defineWebAppPlugin } from "@habitat-ai/sdk/plugins/web";

/** Keep the reader and its DOM dependencies behind the selected browser route. */
export const atlas = defineWebAppPlugin.factory()({
  capability: "civ7-atlas",
  routes: [{ id: "reader", path: "/", module: async () => "@civ7/web-civ7-atlas/browser" }],
});

/** The selected browser entry supplies access to its edition. The reader owns document policy. */
export type ReaderAccess = Readonly<{
  root: HTMLElement;
  location: URL;
  readMarkdown: (source: URL) => Promise<string>;
}>;
export type MountReader = (access: ReaderAccess) => void;
