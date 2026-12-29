import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type DiagnosticFiles, diagnosticFailure } from "../../../diagnostics.js";

export default function diff(files: DiagnosticFiles) {
  return createOclifCommand({
    id: "mapgen:diagnostics:diff",
    summary: "Compare corresponding diagnostic layers from two MapGen runs",
    examples: [
      "<%= config.bin %> mapgen diagnostics diff run-a run-b --prefix foundation.",
      "<%= config.bin %> mapgen diagnostics diff run-a run-b --data-type-key morphology.topography.landMask",
    ],
    args: {
      runDirA: Args.directory({
        description: "First diagnostic run directory",
        exists: true,
        required: true,
      }),
      runDirB: Args.directory({
        description: "Second diagnostic run directory",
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
          ux.stdout(
            JSON.stringify(
              files.diffPathVizRuns({
                runDirA: args.runDirA,
                runDirB: args.runDirB,
                prefix: flags.prefix,
                dataTypeKey: flags["data-type-key"],
              }),
              null,
              2
            )
          );
        },
        catch: (cause) => diagnosticFailure("diff", cause),
      }),
  });
}
