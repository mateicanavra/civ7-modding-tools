import { createHash } from "node:crypto";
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
  readConfig(path: string) {
    const bytes = readFileSync(path);
    // Leave a leading BOM for JSON.parse to reject, as with Buffer.toString.
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    const value: unknown = JSON.parse(decoder.decode(bytes));
    return { value, sha256: createHash("sha256").update(bytes).digest("hex") };
  },
};
