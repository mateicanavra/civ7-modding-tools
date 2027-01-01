import { defineProcessCatalog } from "@habitat-ai/sdk/app";
import { requireResource } from "@habitat-ai/sdk/runtime/resources";
import { TelemetryRuntimeResource } from "@habitat-ai/sdk/telemetry";

export const harnessId = "civ7.elysia";
const resourceRequirements = [
  requireResource({ resource: TelemetryRuntimeResource, reason: "Trace Local API operations" }),
];
export const processes = defineProcessCatalog({
  main: {
    id: "main",
    roles: ["server"],
    harness: harnessId,
    resourceRequirements,
  },
  studio: {
    id: "studio",
    roles: ["web", "server"],
    harness: harnessId,
    resourceRequirements,
  },
});
