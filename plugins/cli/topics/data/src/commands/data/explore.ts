import { spawn } from "node:child_process";
import * as http from "node:http";
import { exploreGraph } from "@civ7/xml-graph";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect, FileSystem, Path } from "effect";
import { resourceFailure } from "../../resource-failure.js";
import { type DataPlatform, loadResourcePaths } from "../../resource-paths.js";
import { graphFiles, publishXml } from "../../xml-output.js";
import { xmlInput } from "../../xml-sources.js";

export default function explore(platform: DataPlatform) {
  return createOclifCommand({
    id: "data:explore",
    summary: "Crawl + render + open a visualization in one pipeline.",
    description: `Runs the full pipeline: crawl resources for a seed, emit graph.json/graph.dot, render SVG, and optionally open a visualizer (local SVG or Graphviz Online).`,
    examples: [
      "<%= config.bin %> data explore LEADER_AMINA",
      "<%= config.bin %> data explore LEADER_AMINA --serve --no-open",
      "<%= config.bin %> data explore CIVILIZATION_ROME --openOnline",
    ],
    args: {
      seed: Args.string({
        description: "Seed identifier: Table:ID or an ID with a known prefix (e.g., LEADER_*)",
        required: true,
      }),
      outDir: Args.string({
        description: "Output directory (default: configured graph directory for this seed)",
        required: false,
      }),
    } as const,
    flags: {
      config: Flags.string({ description: "Path to config file", required: false }),
      profile: Flags.string({
        description: "Profile key from config",
        required: false,
        default: "default",
      }),
      root: Flags.string({
        description: "Override root folder (XML dir) if not using config",
        required: false,
      }),
      engine: Flags.option({
        description: "Graphviz engine",
        options: ["dot", "neato", "fdp", "sfdp", "circo", "twopi"] as const,
        default: "dot",
      })(),
      open: Flags.boolean({
        allowNo: true,
        description: "Open the local visualization in your default browser",
        default: true,
      }),
      openOnline: Flags.boolean({
        description:
          "Open GraphvizOnline with DOT in the URL hash (may be too long for big graphs)",
        default: false,
      }),
      maxUrlLength: Flags.integer({
        description: "Max URL length for online viewer (guard)",
        default: 8000,
      }),
      // Viewer options
      vizHtml: Flags.boolean({
        description:
          "Emit a local HTML viewer (graph.html) that embeds the generated SVG and adds pan/zoom",
        default: true,
        aliases: ["viz.html"],
      }),
      serve: Flags.boolean({
        description:
          "Serve the output directory and print the viewer URL. Use --no-open to skip the local browser.",
        default: false,
      }),
      port: Flags.integer({
        description: "Port for --serve (default 3000 or next free)",
        default: 3000,
      }),
    } as const,
    effect: ({ args, flags }) =>
      Effect.gen(function* () {
        const paths = yield* loadResourcePaths(flags);
        const root = paths.resources(flags.root);
        const seed = args.seed;
        const { sources, describeSource } = yield* xmlInput("explore", root);
        // Guard against accidental boolean strings being parsed as OUTDIR (e.g., --open=false)
        let outDirArg = args.outDir;
        if (
          outDirArg === "false" ||
          outDirArg === "true" ||
          (outDirArg && outDirArg.startsWith("--"))
        ) {
          outDirArg = undefined;
        }
        const outDir = paths.graph(seed, outDirArg);

        const useHtmlViewer = Boolean(flags.vizHtml);
        const result = yield* Effect.tryPromise(() =>
          exploreGraph({
            sources,
            describeSource,
            seed,
            engine: flags.engine,
            emitHtml: useHtmlViewer,
            log: ux.stdout,
          })
        );
        yield* publishXml("explore", outDir, graphFiles(result));
        const path = yield* Path.Path;
        const listener = useHtmlViewer && flags.serve ? yield* viewerHandler(outDir) : undefined;
        const { dot } = result;
        const svgPath = path.join(outDir, "graph.svg");
        const htmlPath = result.html ? path.join(outDir, "graph.html") : null;
        yield* Effect.tryPromise(async () => {
          ux.stdout(`Explore pipeline complete. Output: ${outDir}`);

          const served = listener ? await startStaticServer(listener, flags.port!) : undefined;
          if (served) {
            const viewer = `${served.url}/graph.html`;
            ux.stdout(`Serving ${outDir} at ${viewer} (Ctrl+C to stop)`);
            if (flags.open) await openUrl(viewer);
          } else if (flags.open && process.stdout.isTTY && !process.env.CI) {
            await openInBrowser(htmlPath ?? svgPath);
          }
          if (flags.openOnline) {
            const url = buildGraphvizOnlineUrl(dot, flags.maxUrlLength!);
            if (url) await openUrl(url);
            else ux.warn(`DOT too large for URL (>${flags.maxUrlLength}). Skipping online viewer.`);
          }
          if (served) await new Promise<void>((resolve) => served.server.once("close", resolve));
        });
      }).pipe(
        Effect.mapError((error) => resourceFailure("explore", error)),
        Effect.provide(platform)
      ),
  });
}
async function openInBrowser(absPath: string): Promise<void> {
  const platform = process.platform;
  const target = absPath;
  const args: string[] = [];
  if (platform === "darwin") {
    await execDetached("open", [target]);
  } else if (platform === "win32") {
    await execDetached("cmd", ["/c", "start", "", target]);
  } else {
    await execDetached("xdg-open", [target]);
  }
}
async function openUrl(url: string): Promise<void> {
  const platform = process.platform;
  if (platform === "darwin") {
    await execDetached("open", [url]);
  } else if (platform === "win32") {
    await execDetached("cmd", ["/c", "start", "", url]);
  } else {
    await execDetached("xdg-open", [url]);
  }
}
function buildGraphvizOnlineUrl(dot: string, maxLen: number): string | null {
  const base = "https://dreampuf.github.io/GraphvizOnline/?engine=dot#";
  const enc = encodeURIComponent(dot);
  const url = base + enc;
  if (url.length > maxLen) return null;
  return url;
}
function execDetached(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", reject);
    child.unref();
    resolve();
  });
}

// HTTP calls back after the command starts listening. Keep the command's app-provided
// services for those reads, including when the browser requests a report again.
const viewerHandler = Effect.fnUntraced(function* (rootDir: string) {
  const path = yield* Path.Path;
  const run = Effect.runPromiseWith(yield* Effect.context<FileSystem.FileSystem>());
  const root = path.resolve(rootDir);
  const read = Effect.fnUntraced(function* (file: string) {
    const fs = yield* FileSystem.FileSystem;
    const info = yield* Effect.result(fs.stat(file));
    if (info._tag === "Failure" || info.success.type !== "File") return undefined;
    return yield* fs.readFile(file);
  });
  const contentTypes: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".svg": "image/svg+xml; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".dot": "text/vnd.graphviz; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
  };

  const handle: http.RequestListener = async (req, res) => {
    try {
      if (!req.url) {
        res.statusCode = 400;
        res.end("Bad Request");
        return;
      }
      const url = new URL(req.url, "http://localhost");
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === "/") pathname = "/graph.html";
      const safePath = path.join(root, pathname);
      const relative = path.relative(root, safePath);
      if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        res.statusCode = 403;
        res.end("Forbidden");
        return;
      }
      const data = await run(read(safePath));
      if (data === undefined) {
        res.statusCode = 404;
        res.end("Not Found");
        return;
      }
      const ext = path.extname(safePath).toLowerCase();
      const ctype = contentTypes[ext] || "application/octet-stream";
      res.setHeader("Content-Type", ctype);
      res.statusCode = 200;
      res.end(data);
    } catch (_err) {
      res.statusCode = 500;
      res.end("Internal Server Error");
    }
  };
  return handle;
});

function startStaticServer(
  handle: http.RequestListener,
  desiredPort: number
): Promise<{ server: http.Server; url: string; port: number }> {
  const server = http.createServer(handle);
  function listen(port: number): Promise<{ port: number }> {
    return new Promise((resolve) => {
      server.once("error", () => {
        // Retry with ephemeral port 0
        server.removeAllListeners("error");
        server.listen(0, "127.0.0.1", () => {
          const addr = server.address();
          const actual = typeof addr === "string" ? port : (addr?.port ?? port);
          resolve({ port: actual });
        });
      });
      server.listen(port, "127.0.0.1", () => {
        const addr = server.address();
        const actual = typeof addr === "string" ? port : (addr?.port ?? port);
        resolve({ port: actual });
      });
    });
  }

  return listen(Math.max(0, desiredPort || 3000)).then(({ port }) => {
    const url = `http://localhost:${port}`;
    return { server, url, port };
  });
}
