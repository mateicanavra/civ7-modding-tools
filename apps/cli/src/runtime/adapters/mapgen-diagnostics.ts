import { readFileSync } from "node:fs";
import {
  createDiagnosticDumpAdapters,
  diffPathVizRuns,
  readPathVizManifest,
  readTraceEvents,
} from "@civ7/mapgen-diagnostics";

export const diagnostics = {
  createDiagnosticDumpAdapters,
  diffPathVizRuns,
  readPathVizManifest,
  readTraceEvents,
  readConfig: (path: string): unknown => JSON.parse(readFileSync(path, "utf8")),
};
