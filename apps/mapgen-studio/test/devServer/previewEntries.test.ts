import { globSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveConfig } from "vite";
import { expect, it } from "vitest";

it("scans the editor and the lazy preview worker before the first Run", async () => {
  const configFile = fileURLToPath(new URL("../../src/vite.config.ts", import.meta.url));
  const { root, optimizeDeps } = await resolveConfig({ configFile, envFile: false }, "serve");
  const entries = globSync(optimizeDeps.entries ?? "**/*.html", { cwd: root });
  const files = entries.map((entry) => resolve(root, entry));
  const editor = resolve(root, "../../../plugins/web/app/mapgen-studio/src");
  expect(files).toContain(resolve(root, "index.html"));
  expect(files).toContain(resolve(editor, "browser-runner/pipeline.worker.ts"));
});
