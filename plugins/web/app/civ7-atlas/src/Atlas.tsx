import {
  createElement,
  type MouseEvent,
  type ReactNode,
  Suspense,
  use,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { linkHref, type loadDocument, plateUrl, type Reading } from "./reader";

// The same photograph can illustrate several chapters. The shared URL stays unchanged.
function occurrences(url: string) {
  return [...document.querySelectorAll<HTMLAnchorElement>("#atlas a.plate")].filter(
    (link) => link.href === url
  );
}

function rememberPlate(event: MouseEvent<HTMLAnchorElement>) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const link = event.currentTarget;
  const atlasPlate = {
    url: link.href,
    occurrence: occurrences(link.href).indexOf(link),
    top: link.getBoundingClientRect().top,
  };
  window.history.replaceState({ atlasPlate }, "");
  window.history.scrollRestoration = "manual";
}

function restorePosition() {
  const plate = window.history.state?.atlasPlate;
  if (plate) {
    window.history.replaceState(null, "");
    const link = occurrences(plate.url)[plate.occurrence ?? 0];
    if (link) {
      link.focus({ preventScroll: true });
      window.scrollBy(0, link.getBoundingClientRect().top - plate.top);
      return;
    }
  }
  const hash = window.location.hash.slice(1);
  if (!hash) return;
  const target = [...document.querySelectorAll<HTMLElement>("#atlas h2, #atlas h3")].find(
    (item) => encodeURIComponent(item.id) === hash
  );
  target?.focus({ preventScroll: true });
  target?.scrollIntoView?.();
}

function Plate({
  image,
  page,
  standalone = false,
}: {
  image: HTMLImageElement;
  page: Reading;
  standalone?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const url = plateUrl(image.getAttribute("src") ?? "", page.source);
  const missing = <span className="unavailable">Plate unavailable. {image.alt}</span>;
  if (!url) return missing;
  const media = <img src={url} alt={image.alt} decoding="async" onError={() => setFailed(true)} />;
  if (image.closest("a")) return failed ? missing : media;
  const plate = failed ? (
    missing
  ) : (
    <a className="plate" href={url} onClick={rememberPlate}>
      {media}
      <span>Open full size ↗</span>
    </a>
  );
  if (!standalone) return plate;
  return (
    <figure>
      {plate}
      {image.title && <figcaption>{image.title}</figcaption>}
    </figure>
  );
}

// Micromark escapes raw HTML. Project its structure into React without injecting markup.
function content(parent: ParentNode, page: Reading): ReactNode {
  return Array.from(parent.childNodes, (node, key) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.textContent?.trim() && /^(TABLE|THEAD|TBODY|TR)$/.test(parent.nodeName))
        return null;
      return node.textContent;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const el = node as HTMLElement;
    return renderElement(el, page, key);
  });
}

// A loaded document is immutable. Source positions distinguish repeated siblings.
function renderElement(el: HTMLElement, page: Reading, key: number): ReactNode {
  const tag = el.localName;
  if (tag === "img") return <Plate key={key} image={el as HTMLImageElement} page={page} />;
  if (tag === "p" && el.childNodes.length === 1 && el.firstElementChild?.localName === "img") {
    return (
      <Plate key={key} image={el.firstElementChild as HTMLImageElement} page={page} standalone />
    );
  }
  const children = content(el, page);
  if (tag === "a") {
    const href = linkHref(el.getAttribute("href") ?? "", page.source, page.books);
    return href ? (
      <a key={key} href={href} title={el.title || undefined} rel="noreferrer">
        {children}
      </a>
    ) : (
      children
    );
  }
  const props = {
    key,
    className: el.className || undefined,
    id: el.id || undefined,
    tabIndex: el.id ? -1 : undefined,
    align: el.getAttribute("align") ?? undefined,
    start: el.getAttribute("start") ?? undefined,
  };
  return el.hasChildNodes() ? createElement(tag, props, children) : createElement(tag, props);
}

function ReadingView({ page }: { page: Reading }) {
  const restored = useRef(false);
  useLayoutEffect(() => {
    document.title = page.heading.textContent.trim() + " · Civ VII Atlas";
    document.getElementById("atlas")!.className = page.book ? "book" : "shelf";
    if (!restored.current) {
      restored.current = true;
      restorePosition();
    }
  }, [page]);

  return (
    <>
      {page.book && page.navigation.length > 0 && (
        <>
          <h1>{content(page.heading, page)}</h1>
          <nav aria-label="Chapters">
            <strong>In this book</strong>
            <ol>
              {page.navigation.map(({ id, title }) => (
                <li key={id}>
                  <a href={"#" + id}>{title}</a>
                </li>
              ))}
            </ol>
          </nav>
        </>
      )}
      <article>
        {content(page.body, page)}
        <a className="back" href="#atlas">
          Back to top ↑
        </a>
      </article>
    </>
  );
}

type PageProps = { page: ReturnType<typeof loadDocument> };

function Reader({ page }: PageProps) {
  const result = use(page);
  if (result.available) return <ReadingView page={result} />;
  const book = result.book !== null;
  return (
    <>
      <h1>{book ? "Book unavailable" : "Atlas unavailable"}</h1>
      <p>
        {book
          ? "Check the recipe list for an available edition."
          : "The book list could not be opened. Check the connection and try again."}
      </p>
      <a href={book ? "./" : window.location.href}>{book ? "All recipes" : "Try again"}</a>
    </>
  );
}

export function Atlas({ page }: PageProps) {
  return (
    <Suspense fallback="Opening the Atlas…">
      <Reader page={page} />
    </Suspense>
  );
}
