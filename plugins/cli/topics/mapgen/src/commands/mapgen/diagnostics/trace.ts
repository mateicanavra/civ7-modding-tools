import { isTraceDataRecordEvent } from "@civ7/mapgen-diagnostics";
import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Args, Flags, ux } from "@oclif/core";
import { Effect } from "effect";
import { type DiagnosticFiles, diagnosticFailure } from "../../../diagnostics.js";

export default function trace(files: DiagnosticFiles) {
  return createOclifCommand({
    id: "mapgen:diagnostics:trace",
    summary: "Read selected trace events from one MapGen diagnostic run",
    examples: [
      "<%= config.bin %> mapgen diagnostics trace run-a --event-prefix hydrology.",
      "<%= config.bin %> mapgen diagnostics trace run-a --event-kind morphology.landmassPlates.summary",
    ],
    args: {
      runDir: Args.directory({
        description: "Diagnostic run directory",
        exists: true,
        required: true,
      }),
    },
    flags: {
      "event-kind": Flags.string({ description: "Include only this exact trace data kind" }),
      "event-prefix": Flags.string({
        description: "Include only trace data kinds with this prefix",
      }),
    },
    effect: ({ args, flags }) =>
      Effect.try({
        try: () => {
          const eventKind = flags["event-kind"];
          const eventPrefix = flags["event-prefix"];
          const trace = files.readDumpTrace(args.runDir);
          const events = trace.events
            .filter(isTraceDataRecordEvent)
            .map((event) => ({
              tsMs: event.tsMs,
              stepId: event.stepId,
              stageId: event.stageId,
              kind: typeof event.data.kind === "string" ? event.data.kind : null,
              data: event.data,
            }))
            .filter((event) => {
              if (eventKind && event.kind !== eventKind) return false;
              if (
                eventPrefix &&
                typeof event.kind === "string" &&
                !event.kind.startsWith(eventPrefix)
              ) {
                return false;
              }
              if (eventPrefix && typeof event.kind !== "string") return false;
              return true;
            });

          const report = { runDir: args.runDir, count: events.length, events };
          ux.stdout(
            JSON.stringify(trace.success ? report : { ...report, success: false }, null, 2)
          );
        },
        catch: (cause) => diagnosticFailure("trace", cause),
      }),
  });
}
