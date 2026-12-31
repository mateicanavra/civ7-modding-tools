import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Atlas } from "./Atlas.tsx";
import { loadDocument } from "./reader.ts";

const base = "https://example.test/trials/atlas/";
let root;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function close() {
  if (!root) return;
  act(() => root.unmount());
  window.close();
  root = undefined;
}

afterEach(close);

async function read(search, text) {
  close();
  const { window } = new JSDOM("<main id='atlas'></main>", { url: base + search });
  const { document, Node } = window;
  Object.assign(globalThis, { window, document, Node });
  const requests = [];
  async function mount(markdown = text) {
    if (root) act(() => root.unmount());
    root = createRoot(document.getElementById("atlas"));
    const page = loadDocument(new URL(document.URL), async (url, options) => {
      requests.push([String(url), options]);
      return new Response(markdown, { status: markdown === null ? 404 : 200 });
    });
    await act(async () => {
      root.render(createElement(StrictMode, null, createElement(Atlas, { page })));
      await page;
    });
  }
  await mount();
  return { document, requests, mount };
}

test("follow a shelf link to the selected nested book and preserve independent studies", async () => {
  const shelf = await read(
    "",
    "# Maps\n\n- [Coasts](coasts/book.md#estuaries)\n- [Field notes](../../old/index.html)"
  );
  assert.deepEqual(shelf.requests, [[base + "books/index.md", { redirect: "error" }]]);
  const [entry, old] = shelf.document.links;
  assert.equal(entry.href, base + "?book=coasts#estuaries");
  assert.equal(old.href, "https://example.test/trials/old/index.html");
  const { document, requests } = await read(
    entry.href.slice(base.length),
    `# Coasts
## Estuaries

![Channel splits](plates/fork.png "Modeled course")

| Hex | Height |
| --- | ---: |
| A | 1 |

## Estuaries`
  );
  assert.deepEqual(requests, [[base + "books/coasts/book.md", { redirect: "error" }]]);
  assert.equal(document.title, "Coasts · Civ VII Atlas");
  assert.equal(document.activeElement.id, "estuaries");
  assert.deepEqual(
    [...document.querySelectorAll("nav a")].map((a) => a.hash),
    ["#estuaries", "#estuaries-2"]
  );
  const plate = document.querySelector("figure a");
  assert.equal(plate.href, base + "books/coasts/plates/fork.png");
  assert.equal(plate.querySelector("img").alt, "Channel splits");
  assert.equal(plate.querySelector("img").src, plate.href);
  assert.equal(document.querySelector("figcaption").textContent, "Modeled course");
  assert.equal(document.querySelector("td").textContent, "A");
  act(() => {
    plate.querySelector("img").dispatchEvent(new document.defaultView.Event("error"));
  });
  assert.match(document.querySelector("figure").textContent, /Plate unavailable. Channel splits/);
});

test("Back distinguishes two occurrences of the same photo without changing the chapter URL", async () => {
  const book =
    '# Coasts\n## Tides\n\n![Low](tide.png "Morning")\n\n## Evening\n\n![High](tide.png "Evening")';
  const { document, mount } = await read("?book=coasts#evening", book);
  const { history, MouseEvent } = document.defaultView;
  const high = document.querySelectorAll("a.plate")[1];
  high.getBoundingClientRect = () => ({ top: 163 });
  const scrolls = [];
  document.defaultView.scrollBy = (x, y) => scrolls.push([x, y]);
  document.addEventListener("click", (event) => event.preventDefault());
  const click = (ctrlKey) =>
    high.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey }));
  click(true);
  assert.equal(history.state, null);
  click(false);
  assert.equal(history.scrollRestoration, "manual");
  assert.equal(document.URL, base + "?book=coasts#evening");
  await mount();
  assert.equal(document.activeElement, document.querySelectorAll("a.plate")[1]);
  assert.deepEqual(scrolls, [[0, -163]]);
  await mount();
  assert.equal(document.activeElement.id, "evening");
  assert.equal(scrolls.length, 1);
});

test("a legacy plate bookmark still restores, but a missing occurrence falls back to the chapter", async () => {
  const { document, mount } = await read(
    "?book=coasts#tides",
    "# Coasts\n## Tides\n\n![Low](low.png)"
  );
  const { history } = document.defaultView;
  document.defaultView.scrollBy = () => {};
  const plate = { url: document.querySelector(".plate").href, top: 100 };
  history.replaceState({ atlasPlate: plate }, "");
  await mount();
  assert.equal(document.activeElement, document.querySelector(".plate"));
  history.replaceState({ atlasPlate: { ...plate, occurrence: 1 } }, "");
  await mount();
  assert.equal(document.activeElement.id, "tides");
});

test("raw elements stay text and remote or out-of-book plates never attach", async () => {
  const { document } = await read(
    "?book=test",
    `# Field guide

<script>bad()</script>

![remote](https://example.org/a.png)

![outside](../other/a.png)

![path](file:///tmp/p.png)

[bad](javascript:bad)`
  );
  assert.equal(document.querySelector("img,script,a[href^='javascript:']"), null);
  assert.match(document.body.textContent, /<script>bad/);
  assert.equal(document.querySelectorAll(".unavailable").length, 3);
});

test("bad book selectors never issue a request and missing books offer a way back", async () => {
  const bad = await read("?book=..%2Fmissing", "# Wrong");
  assert.equal(bad.requests.length, 0);
  for (const text of [null, "", "<html>fallback</html>", "# A\n# B"]) {
    const { document } = await read("?book=test", text);
    assert.match(document.body.textContent, /Book unavailable/);
    assert.equal(document.querySelector("a").href, base);
  }
});

test("reload reads edited Markdown and resolves studies from the book folder", async () => {
  const { document, mount, requests } = await read(
    "?book=coasts#inlet",
    "# Coasts\n## Inlet\n\nFirst draft"
  );
  const updated =
    '# Coasts\n## Inlet\n\n![Inlet](inlet.jpg "A second look")\n\n[Observed view](field.html?world=0&hex=17)';
  await mount(updated);
  assert.equal(requests.length, 2);
  assert.doesNotMatch(document.body.textContent, /First draft/);
  assert.equal(document.querySelector("figcaption").textContent, "A second look");
  assert.equal(
    document.querySelector('a[href*="field.html"]').href,
    base + "books/coasts/field.html?world=0&hex=17"
  );
  assert.equal(document.activeElement.id, "inlet");
});

test("empty shelf offers retry without inventing a book", async () => {
  const { document } = await read("", "");
  assert.equal(document.querySelector("h1").textContent, "Atlas unavailable");
  assert.equal(document.querySelector("a").href, base);
});
