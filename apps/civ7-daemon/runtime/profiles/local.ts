import { localSocketCiv7TunerProvider } from "@civ7/tuner/providers/local-socket";
import { civ7Tuner } from "@civ7/tuner/runtime";
import { defineRuntimeProfile, providerSelection } from "@habitat-ai/sdk/runtime/profiles";
import { defineOpenTelemetryNodeRuntimeProvider } from "@habitat-ai/sdk/telemetry";
import { harnessId } from "../processes.js";

export function local(port: number) {
  return defineRuntimeProfile({
    id: "local",
    providers: [
      providerSelection({
        provider: defineOpenTelemetryNodeRuntimeProvider({
          releaseDeadline: () => ({ deadlineMonotonicMilliseconds: performance.now() + 1500 }),
        }),
        config: { kind: "runtime.config", key: "telemetry" },
      }),
      providerSelection({
        resource: civ7Tuner,
        provider: localSocketCiv7TunerProvider({ host: "127.0.0.1", port, env: {} }),
      }),
    ],
    configSources: [{ kind: "memory" }],
    harnesses: [harnessId],
  });
}
