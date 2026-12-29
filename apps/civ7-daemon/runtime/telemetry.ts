import type { OpenTelemetryNodeConfig } from "@habitat-ai/sdk/telemetry";

/** Use the identity returned by operations.current for this daemon lifetime. */
export function daemonTelemetry(processInstanceId: string, port?: number): OpenTelemetryNodeConfig {
  const processIdentity = { serviceName: "civ7-daemon", processRole: "server", processInstanceId };
  if (port === undefined) return { enabled: false, processIdentity };
  return {
    enabled: true,
    processIdentity,
    traces: { url: `http://127.0.0.1:${port}/v1/traces`, headers: {}, timeoutMilliseconds: 500 },
    constructionCleanupTimeoutMilliseconds: 500,
    defaultAttributes: {},
    exportedNames: ["server.operation"],
    exportedAttributePaths: ["rpc.method"],
    exportedAttributeValues: {
      "rpc.method": [
        "operations.current",
        "saveDeploy.start",
        "saveDeploy.status",
        "runInGame.start",
        "runInGame.status",
        "runInGame.cancel",
        "runInGame.diagnostics",
        "autoplay.status",
        "autoplay.configure",
        "autoplay.start",
        "autoplay.startReceipt",
        "autoplay.stop",
      ],
    },
  };
}
