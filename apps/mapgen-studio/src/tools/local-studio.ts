import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { connectStudio, findStudio, studioTarget } from "@civ7/local-api/studio-host";
import { build, preview } from "vite";
import { studioHost, studioProxy } from "../proxy.ts";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const target = studioTarget(root, process.env);
const pair = await findStudio(target);
if (!pair) throw new Error("Studio lost its Local API before opening.");
const reuse = pair.run !== process.env.NX_INVOCATION_ANCESTOR_PIDS?.split(",").at(-1);
await connectStudio(target, pair, reuse);
if (reuse) {
  console.info("Studio is already running at " + target.editor + "/");
} else {
  // A second Nx invocation must never empty a running editor's worker graph.
  const outDir = mkdtempSync(join(target.directory, "editor-"));
  process.once("SIGINT", () => process.exit(130));
  process.once("exit", () => rmSync(outDir, { recursive: true, force: true }));
  const config = { configFile: "src/vite.config.ts", build: { outDir } };
  await build(config);
  const host = await preview({
    ...config,
    mode: "local-studio",
    plugins: [
      studioHost(studioProxy({ CIV7_LOCAL_API_URL: target.url, CIV7_LOCAL_API_TOKEN: pair.token })),
    ],
  });
  host.printUrls();
}
