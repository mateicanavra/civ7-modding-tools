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

function prepareLinks(doc: Document, page: DocumentFragment, source: URL) {
  const books = new URL("./books/", doc.baseURI);
  for (const link of page.querySelectorAll("a")) {
    const href = link.getAttribute("href") ?? "";
    if (href.startsWith("#")) continue;
    const url = resolveLink(href, source);
    if (!url) {
      link.replaceWith(...link.childNodes);
      continue;
    }
    const book =
      url.href.startsWith(books.href) &&
      /^([a-z0-9-]+)\/book\.md(#.*)?$/.exec(url.href.slice(books.href.length));
    link.href = book ? "?book=" + book[1] + url.hash : url.href;
    link.rel = "noreferrer";
  }
}

function preparePlates(doc: Document, page: DocumentFragment, source: URL) {
  for (const image of page.querySelectorAll("img")) {
    const url = resolveLink(image.getAttribute("src") ?? "", source);
    const missing = doc.createElement("span");
    missing.className = "unavailable";
    missing.textContent = "Plate unavailable. " + image.alt;
    if (
      !url ||
      url.origin !== source.origin ||
      !url.pathname.startsWith(new URL(".", source).pathname) ||
      !/\.(?:webp|png|jpe?g)$/i.test(url.pathname)
    ) {
      image.replaceWith(missing);
      continue;
    }
    image.src = url.href;
    image.decoding = "async";
    if (image.closest("a")) {
      image.addEventListener("error", () => image.replaceWith(missing), { once: true });
      continue;
    }
    const link = doc.createElement("a");
    link.href = url.href;
    link.className = "plate";
    // On Back, WebKit can apply the old scroll offset before the plates have heights.
    link.addEventListener("click", (event) => {
      const history = doc.defaultView?.history;
      if (!history || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const atlasPlate = { url: link.href, top: link.getBoundingClientRect().top };
      history.replaceState({ atlasPlate }, "");
      history.scrollRestoration = "manual";
    });
    const original = doc.createElement("span");
    original.textContent = "Open full size ↗";
    image.addEventListener("error", () => link.replaceWith(missing), { once: true });
    const container = image.parentElement;
    if (container?.tagName === "P" && container.childNodes.length === 1) {
      const figure = doc.createElement("figure");
      container.replaceWith(figure);
      figure.append(link);
      link.append(image, original);
      if (image.title) {
        const caption = doc.createElement("figcaption");
        caption.textContent = image.title;
        image.removeAttribute("title");
        figure.append(caption);
      }
    } else {
      image.replaceWith(link);
      link.append(image, original);
    }
  }
}

function chapters(doc: Document, page: DocumentFragment) {
  const nav = doc.createElement("nav");
  nav.setAttribute("aria-label", "Chapters");
  const label = doc.createElement("strong");
  label.textContent = "In this book";
  const list = doc.createElement("ol");
  const ids = new Set(["atlas"]);
  for (const heading of page.querySelectorAll<HTMLElement>("h2,h3")) {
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
    heading.tabIndex = -1;
    if (heading.tagName !== "H2") continue;
    const item = doc.createElement("li");
    const link = doc.createElement("a");
    link.href = "#" + id;
    link.textContent = title;
    item.append(link);
    list.append(item);
  }
  if (list.children.length) nav.append(label, list);
  return nav;
}

/** Mount one operator-supplied book or the shelf. All links are relative to the static release. */
export async function openAtlas(doc: Document, read: typeof fetch) {
  const main = doc.querySelector("main")!;
  const location = new URL(doc.URL);
  const book = location.searchParams.get("book");
  main.textContent = "Opening the Atlas…";
  try {
    if (book !== null && !/^[a-z0-9-]+$/.test(book)) throw new Error();
    const source = new URL(book ? "./books/" + book + "/book.md" : "./books/index.md", location);
    const response = await read(source, { redirect: "error" });
    if (!response.ok) throw new Error();
    const template = doc.createElement("template");
    // Markdown escapes raw HTML by default. Resolve media in inert content before attaching it.
    template.innerHTML = micromark(await response.text(), {
      extensions: [gfmTable()],
      htmlExtensions: [gfmTableHtml()],
    });
    const page = template.content;
    const heading = page.querySelector("h1");
    if (!heading?.textContent.trim() || page.querySelectorAll("h1").length !== 1) throw new Error();
    prepareLinks(doc, page, source);
    preparePlates(doc, page, source);
    const nav = chapters(doc, page);
    const article = doc.createElement("article");
    article.append(page);
    const back = doc.createElement("a");
    back.className = "back";
    back.href = "#atlas";
    back.textContent = "Back to top ↑";
    article.append(back);
    doc.title = heading.textContent.trim() + " · Civ VII Atlas";
    main.className = book ? "book" : "shelf";
    main.replaceChildren(article);
    if (book && nav.childElementCount) main.prepend(heading, nav);
    const view = doc.defaultView;
    const plate = view?.history.state?.atlasPlate;
    if (view && plate) {
      view.history.replaceState(null, "");
      const link = [...main.querySelectorAll<HTMLAnchorElement>("a.plate")].find(
        (item) => item.href === plate.url
      );
      if (link) {
        link.focus({ preventScroll: true });
        view.scrollBy(0, link.getBoundingClientRect().top - plate.top);
        return;
      }
    }
    if (location.hash) {
      // A broken anchor must leave a valid book readable.
      const target = [...main.querySelectorAll<HTMLElement>("h2,h3")].find(
        (item) => encodeURIComponent(item.id) === location.hash.slice(1)
      );
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.();
    }
  } catch {
    main.replaceChildren();
    const heading = doc.createElement("h1");
    heading.textContent = book !== null ? "Book unavailable" : "Atlas unavailable";
    const message = doc.createElement("p");
    message.textContent =
      book !== null
        ? "Check the recipe list for an available edition."
        : "The book list could not be opened. Check the connection and try again.";
    const retry = doc.createElement("a");
    retry.href = book !== null ? "./" : location.href;
    retry.textContent = book !== null ? "All recipes" : "Try again";
    main.append(heading, message, retry);
  }
}
