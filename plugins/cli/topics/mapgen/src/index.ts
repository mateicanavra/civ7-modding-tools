import { defineCliTopicPlugin } from "@habitat-ai/sdk/plugins/cli";
import MapgenDiagnosticsDiff from "./commands/mapgen/diagnostics/diff.js";
import MapgenDiagnosticsDump from "./commands/mapgen/diagnostics/dump.js";
import MapgenDiagnosticsList from "./commands/mapgen/diagnostics/list.js";
import MapgenDiagnosticsTrace from "./commands/mapgen/diagnostics/trace.js";
import MapgenMetricsReport from "./commands/mapgen/metrics/report.js";
import type { DiagnosticFiles } from "./diagnostics.js";
import { services } from "./services.js";
export function mapgenTopic(files: DiagnosticFiles) {
  return defineCliTopicPlugin({
    capability: "mapgen",
    services,
    commands: [
      MapgenDiagnosticsDiff(files),
      MapgenDiagnosticsDump(files),
      MapgenDiagnosticsList(files),
      MapgenDiagnosticsTrace(files),
      MapgenMetricsReport,
    ],
  });
}
