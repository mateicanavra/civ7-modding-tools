import { readFileSync } from "node:fs";
import {
  createDiagnosticDumpAdapters,
  diffPathVizRuns,
  readDumpTrace,
  readPathVizManifest,
} from "@civ7/mapgen-diagnostics";

export const diagnostics = {
  createDiagnosticDumpAdapters,
  diffPathVizRuns,
  readDumpTrace,
  readPathVizManifest,
  readConfig: (path: string): unknown => JSON.parse(readFileSync(path, "utf8")),
};
