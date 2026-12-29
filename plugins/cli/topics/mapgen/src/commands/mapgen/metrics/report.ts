import { createOclifCommand } from "@habitat-ai/sdk/plugins/cli/oclif";
import { Errors, Flags, ux } from "@oclif/core";
import {
  evaluateStandardMetricStudies,
  type StandardMetricStudyScope,
  selectStandardMetricStudies,
} from "@swooper/swooper-physics/standard/metrics";
import { Data, Effect } from "effect";

export class MetricsReportFailure extends Data.TaggedError("MetricsReportFailure")<{
  readonly scope: StandardMetricStudyScope;
  readonly cause: unknown;
  readonly message: string;
}> {}

export default createOclifCommand({
  id: "mapgen:metrics:report",
  summary: "Evaluate core Earthlike metric studies or opt in to configuration stress",
  args: {},
  flags: {
    scope: Flags.option({
      description: "Qualification scope; all includes biased configuration-stress studies",
      options: ["earthlike-core", "all"] as const satisfies readonly StandardMetricStudyScope[],
      default: "earthlike-core",
    })(),
  },
  effect: ({ flags }) =>
    Effect.tryPromise({
      try: async () => {
        const studies = selectStandardMetricStudies(flags.scope);
        const originalLog = console.log;
        console.log = (...args: unknown[]) => console.error(...args);
        let evaluation: ReturnType<typeof evaluateStandardMetricStudies>;
        try {
          evaluation = evaluateStandardMetricStudies(studies);
        } finally {
          console.log = originalLog;
        }
        const targets = evaluation.studies.flatMap((study) =>
          study.kind === "sample"
            ? study.scenario.targets
            : [...study.cohortTargets, ...study.scenarios.flatMap((scenario) => scenario.targets)]
        );
        const failedTargets = targets.filter((target) => target.status === "fail").length;

        // Flush the complete JSON before oclif can terminate on failed metrics.
        await new Promise<void>((resolve, reject) => {
          process.stdout.write(`${JSON.stringify(evaluation)}\n`, (error) => {
            if (error && !("code" in error && error.code === "EPIPE")) reject(error);
            else resolve();
          });
        });
        ux.stderr(
          `Standard metrics ${evaluation.status}: ${evaluation.scenarioCount} scenarios, ` +
            `${targets.length - failedTargets}/${targets.length} targets passed.`
        );
        if (evaluation.status === "fail") ux.exit(1);
      },
      catch: (cause) => {
        if (cause instanceof Errors.CLIError || (cause instanceof Error && "code" in cause))
          return cause;
        return new MetricsReportFailure({
          scope: flags.scope,
          cause,
          message: cause instanceof Error ? cause.message : "Could not produce the metrics report.",
        });
      },
    }),
});
