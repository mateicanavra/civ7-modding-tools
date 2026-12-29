import { fileURLToPath } from "node:url";
import { createOclifHost } from "@habitat-ai/cli/host";
import { startApp } from "@habitat-ai/sdk/app";
import { entrypoint, sourceBundle } from "../cli.js";
import { harnessId } from "../runtime/processes.js";

const development = import.meta.url.endsWith(".ts");
const root = fileURLToPath(new URL(development ? ".." : "../..", import.meta.url));
const host = createOclifHost({
  root,
  harnessId,
  sourceBundle,
  ...(development ? { discoveryModule: "./cli.ts" } : {}),
});
await host.execute(() =>
  startApp(entrypoint, {
    sources: { appRoot: root },
    integrations: [host.integration],
    finalization: { policy: "waitForNativeStop", deadlineMs: 1000 },
  })
);
