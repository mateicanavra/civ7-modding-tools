import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { startDocsifyPreview } from "../../src/docsify-preview";

test("Docsify serves only the selected site and fails on an occupied port", async () => {
  const root = mkdtempSync(join(tmpdir(), "civ7 reader-"));
  try {
    writeFileSync(join(root, "index.html"), "project reader");
    writeFileSync(join(root, "DOCS.md"), "project content");
    writeFileSync(join(root, ".private"), "not for display");
    const { server, url } = await startDocsifyPreview(root, "127.0.0.1", 0);
    try {
      const { hostname, port } = new URL(url);
      expect(hostname).toBe("127.0.0.1");
      expect(await (await fetch(url)).text()).toBe("project reader");
      expect(await (await fetch(url + "/DOCS.md")).text()).toBe("project content");
      expect((await fetch(url + "/.private")).status).toBe(404);
      expect((await fetch(url + "/missing")).status).toBe(404);
      await expect(startDocsifyPreview(root, hostname, Number(port))).rejects.toMatchObject({
        code: "EADDRINUSE",
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
