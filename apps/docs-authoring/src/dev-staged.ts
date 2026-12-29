import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, type FSWatcher, watch } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { siteRoot } from "./site.js";
import { normalizeCodeBlocks } from "./update-code-blocks.js";

function normalize() {
  try {
    normalizeCodeBlocks();
  } catch (error) {
    console.warn("Code block normalization failed (continuing):", error);
  }
}

async function preview() {
  const require = createRequire(import.meta.url);
  const mintlify = require.resolve("mintlify/index.js");
  normalize();
  const watchers: FSWatcher[] = [];
  let pending: NodeJS.Timeout | undefined;
  const schedule = () => {
    clearTimeout(pending);
    pending = setTimeout(normalize, 200);
  };

  try {
    for (const section of ["official", "community"]) {
      const dir = join(siteRoot, section);
      if (!existsSync(dir)) continue;
      watchers.push(
        watch(dir, { recursive: true }, (_, name) => {
          if (name && /\.mdx?$/i.test(name)) schedule();
        })
      );
    }
    const config = join(siteRoot, "code-blocks.config.json");
    if (existsSync(config)) watchers.push(watch(config, schedule));
  } catch (error) {
    console.warn("Failed to start documentation watcher (continuing):", error);
  }

  const child = spawn("node", [mintlify, "dev", "-p", "4000", "--no-open"], {
    cwd: siteRoot,
    stdio: "inherit",
  });
  const interrupt = () => child.kill("SIGINT");
  const terminate = () => child.kill("SIGTERM");
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", terminate);
  try {
    await once(child, "close");
    process.exitCode = child.exitCode ?? 1;
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", terminate);
    clearTimeout(pending);
    for (const watcher of watchers) watcher.close();
  }
}

await preview();
