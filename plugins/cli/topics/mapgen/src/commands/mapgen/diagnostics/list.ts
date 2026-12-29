import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { inventoryPathVizLayers } from "@swooper/mapgen-diagnostics";
import { Effect } from "effect";
import { type DiagnosticFiles, diagnosticFailure } from "../../../diagnostics.js";

export default function list(files: DiagnosticFiles) {
  return createOclifCommand({
    id: "mapgen:diagnostics:list",
    summary: "List the layers published by one MapGen diagnostic run",
    examples: [
      "<%= config.bin %> mapgen diagnostics list run-a --prefix hydrology.",
      "<%= config.bin %> mapgen diagnostics list run-a --data-type-key morphology.topography.landMask",
    ],
    args: {
      runDir: Args.directory({
        description: "Diagnostic run directory",
        exists: true,
        required: true,
      }),
    },
    flags: {
      prefix: Flags.string({ description: "Include only data-type keys with this prefix" }),
      "data-type-key": Flags.string({ description: "Include only this exact layer data-type key" }),
    },
    effect: ({ args, flags }) =>
      Effect.try({
        try: () => {
          const manifest = files.readPathVizManifest(args.runDir);
          const layers = inventoryPathVizLayers(manifest, {
            prefix: flags.prefix,
            dataTypeKey: flags["data-type-key"],
          });
          ux.stdout(
            JSON.stringify({ runId: manifest.runId, runDir: args.runDir, layers }, null, 2)
          );
        },
        catch: (cause) => diagnosticFailure("list", cause),
      }),
  });
}
