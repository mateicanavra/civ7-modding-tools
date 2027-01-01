import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { browserBooks } from "../src/books.ts";

test("static release contains only the shell and relative reader assets", () => {
  const html = readFileSync("dist/index.html", "utf8");
  const paths = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]);
  assert.equal(paths.length, 2);
  assert.deepEqual(
    readdirSync("dist", { recursive: true }).sort(),
    ["index.html", "assets", ...paths].sort()
  );
  const script = paths.find((path) => path.endsWith(".js"));
  assert.ok(script && paths.some((path) => path.endsWith(".css")));
  assert.match(readFileSync("dist/" + script, "utf8"), /books\/index\.md/);
});

test("browser access stays under the selected shelf and refuses redirects and failures", async () => {
  const site = new URL("https://example.test/nested/atlas/?book=coasts#bay");
  const requests = [];
  const read = browserBooks(site, async (source, options) => {
    requests.push([String(source), options]);
    return new Response("# Coasts");
  });
  for (const path of [
    "../books/index.md",
    "./books/../other.md",
    "./books-old/index.md",
    "https://other.test/nested/atlas/books/index.md",
  ]) {
    await assert.rejects(read(new URL(path, site)), /outside/);
  }
  assert.equal(requests.length, 0);
  const source = new URL("./books/coasts/book.md", site);
  assert.equal(await read(source), "# Coasts");
  assert.deepEqual(requests, [
    [
      "https://example.test/nested/atlas/books/coasts/book.md",
      { mode: "same-origin", redirect: "error" },
    ],
  ]);
  for (const response of [
    Response.redirect("https://other.test/"),
    new Response(null, { status: 404 }),
    { ok: true, redirected: true },
  ]) {
    await assert.rejects(browserBooks(site, async () => response)(source), /unavailable/);
  }
});
