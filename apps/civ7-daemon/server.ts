import { fileURLToPath } from "node:url";
import { findStudio, publishStudio, studioTarget } from "@civ7/local-api/studio-host";
import { defineEntrypoint, startApp } from "@habitat-ai/sdk/app";
import { createElysiaHarness } from "@habitat-ai/sdk/runtime/harnesses/elysia";
import { harnessId, processes } from "./runtime/processes.js";
import { local } from "./runtime/profiles/local.js";
import { daemonTelemetry } from "./runtime/telemetry.js";
import { createStudioStart } from "./src/runtime/adapters/studio-start.js";
import { selectInstallation } from "./src/runtime/adapters/target-ownership.js";
import { composeDaemon } from "./src/runtime/composition.js";
import { type DaemonConfig, daemonConfig, studioConfig } from "./src/runtime/config.js";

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
  return { origin, stop, serverInstanceId };
}

if (import.meta.main) {
  const root = fileURLToPath(
    new URL(import.meta.url.endsWith(".ts") ? "../../" : "../../../", import.meta.url)
  );
  const args = process.argv.slice(2);
  const paired = args.length === 1 && args[0] === "--pair-studio";
  const config = paired ? studioConfig(root, process.env) : daemonConfig(root, process.env);
  const target = paired ? studioTarget(root, process.env) : undefined;
  const existing = target && (await findStudio(target));
  if (existing) {
    // The foreground Vite task verifies the existing editor before reporting its URL.
    console.info("Civ 7 Local API listening on " + target.url);
  } else {
    const daemon = await startDaemon(
      config,
      paired ? (selectInstallation(config.modsDirectory) ? ["--studio"] : []) : args
    );
    let unpublish: (() => void) | undefined;
    if (target) {
      try {
        const run = process.env.NX_INVOCATION_ANCESTOR_PIDS?.split(",").at(-1);
        if (!run || !/^\d+$/.test(run))
          throw new Error("Start local Studio with nx run mapgen-studio:dev.");
        unpublish = await publishStudio(target, {
          run,
          token: config.token,
          serverInstanceId: daemon.serverInstanceId,
        });
      } catch (error) {
        await daemon.stop();
        throw error;
      }
    }
    console.info("Civ 7 Local API listening on " + daemon.origin + "/rpc");
    const stop = () => {
      unpublish?.();
      unpublish = undefined;
      void daemon.stop().catch(() => {
        console.error("Civ 7 Local API failed to stop cleanly.");
        process.exitCode = 1;
      });
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  }
}
