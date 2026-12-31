import { fileURLToPath } from "node:url";
import { defineEntrypoint, startApp } from "@habitat-ai/sdk/app";
import { createElysiaHarness } from "@habitat-ai/sdk/runtime/harnesses/elysia";
import { harnessId, processes } from "./runtime/processes.js";
import { local } from "./runtime/profiles/local.js";
import { daemonTelemetry } from "./runtime/telemetry.js";
import { createStudioStart } from "./src/runtime/adapters/studio-start.js";
import { composeDaemon } from "./src/runtime/composition.js";
import { type DaemonConfig, daemonConfig } from "./src/runtime/config.js";

/** Only an explicit --studio selects draft Start. Both modes drain admitted work on shutdown. */
export async function startDaemon(config: DaemonConfig, args: readonly string[] = []) {
  if (args.length > 1 || (args.length === 1 && args[0] !== "--studio"))
    throw new Error("Usage: bun dist/server.js [--studio]");
  const studioStart = args[0] === "--studio" ? createStudioStart : undefined;
  const { app, close, serverInstanceId } = await composeDaemon(config, studioStart);
  const entrypoint = defineEntrypoint({
    id: "local",
    app,
    profile: local(config.tunerPort),
    process: processes.main,
    identity: {
      app: app.id,
      process: processes.main.id,
      entrypoint: "local",
      deployment: "local",
      source: "civ7-daemon",
    },
  });
  let origin = "";
  const host = await startApp(entrypoint, {
    sources: {
      appRoot: config.repoRoot,
      memory: { telemetry: daemonTelemetry(serverInstanceId, config.tracePort) },
    },
    integrations: [
      {
        surface: "server/internal",
        harness: createElysiaHarness({
          id: harnessId,
          hostname: "127.0.0.1",
          port: config.port,
          onListening(listener) {
            origin = listener.origin;
          },
        }),
      },
    ],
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
  return { origin, stop };
}

if (import.meta.main) {
  const root = fileURLToPath(
    new URL(import.meta.url.endsWith(".ts") ? "../../" : "../../../", import.meta.url)
  );
  const daemon = await startDaemon(daemonConfig(root, process.env), process.argv.slice(2));
  console.info("Civ 7 Local API listening on " + daemon.origin + "/rpc");
  const stop = () =>
    void daemon.stop().catch(() => {
      console.error("Civ 7 Local API failed to stop cleanly.");
      process.exitCode = 1;
    });
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
