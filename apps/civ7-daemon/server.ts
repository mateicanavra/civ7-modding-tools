import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  connectStudio,
  findStudio,
  publishStudio,
  studioTarget,
} from "@civ7/local-api/studio-host";
import { defineEntrypoint, startApp } from "@habitat-ai/sdk/app";
import { createElysiaHarness, createWebRpcHarness } from "@habitat-ai/sdk/runtime/harnesses/elysia";
import { harnessId, processes } from "./runtime/processes.js";
import { local } from "./runtime/profiles/local.js";
import { daemonTelemetry } from "./runtime/telemetry.js";
import { createStudioStart } from "./src/runtime/adapters/studio-start.js";
import { selectInstallation } from "./src/runtime/adapters/target-ownership.js";
import { composeDaemon } from "./src/runtime/composition.js";
import { type DaemonConfig, daemonConfig, studioConfig } from "./src/runtime/config.js";

/** Only an explicit --studio selects draft Start. Both modes drain admitted work on shutdown. */
export async function startDaemon(
  config: DaemonConfig,
  args: readonly string[] = [],
  browser?: URL
) {
  if (args.length > 1 || (args.length === 1 && args[0] !== "--studio"))
    throw new Error("Usage: bun dist/server.js [--studio]");
  const studioStart = args[0] === "--studio" ? createStudioStart : undefined;
  let origin = "";
  const { app, internal, editor, close, serverInstanceId } = await composeDaemon(
    config,
    studioStart,
    browser ? () => origin : undefined
  );
  const selected = browser ? processes.studio : processes.main;
  const entrypoint = defineEntrypoint({
    id: "local",
    app,
    profile: local(config.tunerPort),
    process: selected,
    identity: {
      app: app.id,
      process: selected.id,
      entrypoint: "local",
      deployment: "local",
      source: "civ7-daemon",
    },
  });
  const listener = {
    id: harnessId,
    hostname: "127.0.0.1",
    port: config.port,
    onListening(url: URL) {
      origin = url.origin;
    },
  };
  const shared =
    browser &&
    editor &&
    createWebRpcHarness({
      ...listener,
      rpcBase: internal.routeBase,
      web: {
        plugin: editor,
        directory: browser,
        navigation: ["/maps/draft"],
        transformIndex(html) {
          if (!html.includes("</head>")) throw new Error("Missing Studio document head.");
          const marker =
            '<meta name="civ7-studio-rpc" content="' + internal.routeBase + '" data-authoring>';
          return html.replace("</head>", marker + "</head>");
        },
      },
      admitHttp(request) {
        const source = request.headers.get("origin");
        const site = request.headers.get("sec-fetch-site");
        if (
          !origin ||
          request.headers.get("host") !== new URL(origin).host ||
          (source !== null && source !== origin) ||
          (site !== null && site !== "same-origin" && !(site === "none" && source === null))
        )
          return new Response(null, { status: 403 });
        return true;
      },
    });
  const host = await startApp(entrypoint, {
    sources: {
      appRoot: config.repoRoot,
      memory: { telemetry: daemonTelemetry(serverInstanceId, config.tracePort) },
    },
    integrations: shared
      ? [
          { surface: "web/app", harness: shared },
          { surface: "server/internal", harness: shared },
        ]
      : [{ surface: "server/internal", harness: createElysiaHarness(listener) }],
    finalization: { policy: "waitForNativeStop", deadlineMs: 10000 },
  });
  let stopping: Promise<void> | undefined;
  function stop() {
    return (stopping ??= close().finally(() => host.stop()));
  }
  if (!origin) {
    await stop();
    throw new Error("Local API did not bind.");
  }
  return { origin, stop, serverInstanceId };
}

function shutdownSignal() {
  const shutdown = new AbortController();
  const stop = () => shutdown.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  return shutdown.signal;
}

async function foreground(signal: AbortSignal, daemon: Awaited<ReturnType<typeof startDaemon>>) {
  if (!signal.aborted) {
    await new Promise<void>((resolve) =>
      signal.addEventListener("abort", () => resolve(), { once: true })
    );
  }
  await daemon.stop();
}

/** Reserve discovery before building. A second opener never writes to the active editor. */
async function launchStudio(root: string) {
  const target = studioTarget(root, process.env);
  const existing = await findStudio(target);
  if (existing) {
    await connectStudio(target, existing, true);
    console.info("Studio is already running at " + target.editor + "/");
    return;
  }

  const config = studioConfig(root, process.env);
  let session: { token: string; serverInstanceId: string } | undefined;
  const signal = shutdownSignal();
  const unpublish = await publishStudio(target, () => (signal.aborted ? undefined : session));
  let outDir: string | undefined;
  try {
    if (signal.aborted) return;
    outDir = mkdtempSync(join(target.directory, "editor-"));
    const build = Bun.spawn(
      [
        "node",
        "node_modules/.bin/vite",
        "build",
        "--config",
        "src/vite.config.ts",
        "--outDir",
        outDir,
        "--sourcemap",
        "false",
      ],
      { cwd: join(root, "apps/mapgen-studio"), stdout: "inherit", stderr: "inherit" }
    );
    const cancel = () => build.kill();
    signal.addEventListener("abort", cancel, { once: true });
    const code = await build.exited;
    signal.removeEventListener("abort", cancel);
    if (signal.aborted) return;
    if (code !== 0) throw new Error("Studio browser build failed.");
    const daemon = await startDaemon(
      config,
      selectInstallation(config.modsDirectory) ? ["--studio"] : [],
      pathToFileURL(outDir + "/")
    );
    if (!signal.aborted) {
      session = { token: config.token, serverInstanceId: daemon.serverInstanceId };
      console.info("Studio is running at " + daemon.origin + "/");
    }
    await foreground(signal, daemon);
  } finally {
    unpublish();
    if (outDir) rmSync(outDir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const root = fileURLToPath(
    new URL(import.meta.url.endsWith(".ts") ? "../../" : "../../../", import.meta.url)
  );
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--local-studio") {
    await launchStudio(root);
  } else {
    const daemon = await startDaemon(daemonConfig(root, process.env), args);
    console.info("Civ 7 Local API listening on " + daemon.origin + "/rpc");
    await foreground(shutdownSignal(), daemon);
  }
}
