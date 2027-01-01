import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";

test("the guide resolves Git links from its own directory and the sidebar from the root", () => {
  const html = readFileSync(join(import.meta.dirname, "../../../docs/index.html"), "utf8");
  const script = html.match(/<script id="project-reader">([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw new Error("Missing project reader configuration");
  const config = runInNewContext(script, {
    window: {},
    URL,
    location: { origin: "http://127.0.0.1:7979" },
  });
  expect(config.homepage).toBe("PRODUCT.md");
  expect(config.loadSidebar).toBe("_sidebar.md");

  // Inspect what the reader passes to Docsify's own link renderer.
  const render = config.markdown.renderer.link.bind({ origin: { link: (href: string) => href } });
  type Hook = (text: string) => string;
  let before: Hook;
  let after: Hook;
  config.plugins[0](
    {
      beforeEach: (fn: Hook) => {
        before = fn;
      },
      afterEach: (fn: Hook) => {
        after = fn;
      },
    },
    { route: { file: "/system/cli/overview.md" } }
  );
  // A MapGen index item must not take the browser's fragment ahead of its heading.
  const body = "## Run Windward\n\n`<toc>` is part of the source.\n";
  const index = '<toc>\n  <item id="run-windward" title="Run Windward"/>\n</toc>\n\n';
  expect(before!(index + body)).toBe(body);
  expect(before!(body)).toBe(body);
  expect(render("OPERATIONS.md#documentation-preview")).toBe(
    "/system/cli/OPERATIONS.md#documentation-preview"
  );
  expect(render("../../process/CONTRIBUTING.md#prerequisites")).toBe(
    "/process/CONTRIBUTING.md#prerequisites"
  );
  expect(render("#run-your-first-command")).toBe("#run-your-first-command");
  expect(render("../../../apps/docs/TESTING.md#preview")).toBe(
    "https://github.com/mateicanavra/civ7-modding-tools/blob/main/apps/docs/TESTING.md#preview"
  );
  expect(render("../../../packages/sdk/")).toBe(
    "https://github.com/mateicanavra/civ7-modding-tools/tree/main/packages/sdk/"
  );
  after!("rendered guide");
  expect(render("system/TESTING.md")).toBe("system/TESTING.md");
});
