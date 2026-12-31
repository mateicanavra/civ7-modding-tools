import { micromark } from "micromark";
import { gfmTable, gfmTableHtml } from "micromark-extension-gfm-table";

function resolveLink(value: string, source: URL): URL | undefined {
  if (!value) return;
  try {
    const url = new URL(value, source);
    if (url.protocol === "https:" || url.protocol === "http:") return url;
  } catch {
    // A bad reference should leave the surrounding text readable.
  }
}

export function linkHref(value: string, source: URL, books: URL) {
  if (value.startsWith("#")) return value;
  const url = resolveLink(value, source);
  if (!url) return;
  const book =
    url.href.startsWith(books.href) &&
    /^([a-z0-9-]+)\/book\.md(#.*)?$/.exec(url.href.slice(books.href.length));
  return book ? "?book=" + book[1] + url.hash : url.href;
}

export function plateUrl(value: string, source: URL) {
  const url = resolveLink(value, source);
  if (
    url?.origin === source.origin &&
    url.pathname.startsWith(new URL(".", source).pathname) &&
    /\.(?:webp|png|jpe?g)$/i.test(url.pathname)
  )
    return url.href;
}

function chapters(page: DocumentFragment) {
  const ids = new Set(["atlas"]);
  const entries = [];
  for (const heading of page.querySelectorAll("h2,h3")) {
    const title = heading.textContent.trim();
    const base =
      title
        .toLowerCase()
        .replace(/[^\p{L}\p{N} -]/gu, "")
        .replace(/ +/g, "-") || "section";
    let id = base;
    for (let n = 2; ids.has(id); n++) id = base + "-" + n;
    ids.add(id);
    heading.id = id;
    if (heading.tagName === "H2") entries.push({ id, title });
  }
  return entries;
}

/** Only parse inert Markdown here. The browser must never load an unchecked image. */
export async function loadDocument(location: URL, read: typeof fetch) {
  const book = location.searchParams.get("book");
  const unavailable = { book, available: false } as const;
  if (book !== null && !/^[a-z0-9-]+$/.test(book)) return unavailable;
  const books = new URL("./books/", location);
  const source = new URL(book ? "./books/" + book + "/book.md" : "./books/index.md", location);
  try {
    const response = await read(source, { redirect: "error" });
    if (!response.ok) return unavailable;
    const template = document.createElement("template");
    template.innerHTML = micromark(await response.text(), {
      extensions: [gfmTable()],
      htmlExtensions: [gfmTableHtml()],
    });
    const body = template.content;
    const heading = body.querySelector("h1");
    if (!heading?.textContent.trim() || body.querySelectorAll("h1").length !== 1)
      return unavailable;
    const navigation = chapters(body);
    if (book && navigation.length) heading.remove();
    return { available: true, book, books, source, body, heading, navigation } as const;
  } catch {
    return unavailable;
  }
}

export type Reading = Extract<Awaited<ReturnType<typeof loadDocument>>, { available: true }>;
