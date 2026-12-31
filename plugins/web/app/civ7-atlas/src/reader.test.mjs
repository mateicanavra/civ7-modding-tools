import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { openAtlas } from "./reader.ts";

const base = "https://example.test/trials/atlas/";
async function read(search, text) {
  const { document } = new JSDOM("<main id='atlas'></main>", { url: base + search }).window;
  const requests = [];
  await openAtlas(document, async (url, options) => {
    requests.push([String(url), options]);
    return new Response(text, { status: text ? 200 : 404 });
  });
  return { document, requests };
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
  plate.querySelector("img").dispatchEvent(new document.defaultView.Event("error"));
  assert.match(document.querySelector("figure").textContent, /Plate unavailable. Channel splits/);
});

test("Back returns to the opened plate without changing the shared chapter link", async () => {
  const book = "# Coasts\n## Tides\n\n![Low](low.png)\n\n![High](high.png)";
  const { document } = await read("?book=coasts#tides", book);
  const { history, MouseEvent } = document.defaultView;
  const high = document.querySelectorAll("a.plate")[1];
  high.getBoundingClientRect = () => ({ top: 163 });
  const scrolls = [];
  document.defaultView.scrollBy = (x, y) => scrolls.push([x, y]);
  high.addEventListener("click", (event) => event.preventDefault());
  const click = (ctrlKey) =>
    high.dispatchEvent(new MouseEvent("click", { cancelable: true, ctrlKey }));
  click(true);
  assert.equal(history.state, null);
  click(false);
  assert.equal(history.scrollRestoration, "manual");
  assert.equal(document.URL, base + "?book=coasts#tides");
  await openAtlas(document, async () => new Response(book));
  assert.equal(document.activeElement.href, high.href);
  assert.deepEqual(scrolls, [[0, -163]]);
  await openAtlas(document, async () => new Response(book));
  assert.equal(document.activeElement.id, "tides");
  assert.equal(scrolls.length, 1);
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
  for (const text of ["", "<html>fallback</html>", "# A\n# B"]) {
    const { document } = await read("?book=test", text);
    assert.match(document.body.textContent, /Book unavailable/);
    assert.equal(document.querySelector("a").href, base);
  }
});
