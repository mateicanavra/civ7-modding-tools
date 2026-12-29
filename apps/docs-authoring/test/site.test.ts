import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const root = join(import.meta.dirname, "../../docs");
const config = JSON.parse(readFileSync(join(root, "docs.json"), "utf8"));
type Page = string | { pages: Page[] };

function routes(page: Page): string[] {
  return typeof page === "string" ? [page] : page.pages.flatMap(routes);
}

function expectAsset(asset: string, owner: string) {
  if (/^https?:\/\//.test(asset)) return;
  expect(
    statSync(join(root, asset), { throwIfNoEntry: false })?.isFile(),
    `${owner} needs ${asset}`
  ).toBe(true);
}

test("the local preview has its entry page, reader summary, and brand assets", () => {
  expect(config.name).toBeTruthy();
  expectAsset("index.mdx", "homepage");
  expectAsset("public/llms.txt", "reader summary");
  expectAsset(config.logo, "logo");
  expectAsset(config.favicon, "favicon");
});

test("Mintlify navigation resolves to pages with local snippets and guide images", () => {
  const pages = (config.navigation.groups as Page[]).flatMap(routes);
  expect(pages).toContain("index");
  for (const page of pages) {
    const text = readFileSync(join(root, page + ".mdx"), "utf8");
    expect(text.trim(), page).not.toBe("");
    // Only rooted MDX imports and public image URLs are part of this offline check.
    for (const [, file] of text.matchAll(/^import .+? from ["'](\/snippets\/[^"']+)["']/gm)) {
      expectAsset(file, page);
    }
    for (const [, url] of text.matchAll(/!\[[^\]]*\]\((\/[^ )]+)\)/g)) {
      expectAsset(decodeURIComponent(url.split(/[?#]/)[0]), page);
    }
  }
});
