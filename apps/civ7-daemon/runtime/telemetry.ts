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
    exportedNames: ["server.operation", "controller.exchange", "tuner.begin", "tuner.take"],
    exportedAttributePaths: [
      "rpc.method",
      "controller.method",
      "controller.outcome",
      "tuner.outcome",
      "tuner.rejection",
    ],
    exportedAttributeValues: {
      "controller.method": [
        "instance.ping",
        "game.autoplayObserve",
        "game.mapSummary",
        "shell.setupInspect",
        "shell.setupApply",
        "shell.hostStart",
      ],
      "controller.outcome": [
        "observed",
        "refused",
        "unavailable",
        "indeterminate",
        "applied",
        "partial-possible",
        "partial-observed",
        "returned-true",
        "returned-false",
        "unknown",
      ],
      "tuner.outcome": [
        "ticket",
        "unavailable",
        "pending",
        "ready",
        "missing",
        "invalid",
        "not-dispatched",
        "indeterminate",
      ],
      "tuner.rejection": [
        "invalid-context",
        "empty",
        "multiple",
        "non-json",
        "state-changed",
        "invalid-ticket",
        "envelope",
      ],
      "rpc.method": [
        "control.reportedSeeds",
        "map.summary",
        "operations.current",
        "saveDeploy.checkInstallation",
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
