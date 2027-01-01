import type { ReaderAccess } from "@civ7/web-civ7-atlas";

/** Read only the current site's static edition, even when Atlas lives under a nested path. */
export function browserBooks(location: URL, request: typeof fetch): ReaderAccess["readMarkdown"] {
  const shelf = new URL("./books/", location);
  return async (source) => {
    if (source.origin !== shelf.origin || !source.pathname.startsWith(shelf.pathname)) {
      throw new Error("Document outside the selected Atlas shelf.");
    }
    const response = await request(source, { mode: "same-origin", redirect: "error" });
    if (!response.ok || response.redirected) throw new Error("Atlas document unavailable.");
    return response.text();
  };
}
