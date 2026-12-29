import { type OperationSummary, unzipResources } from "@civ7/plugin-files";
import {
  applyGeneratedFilePlan,
  type GeneratedFilePlan,
  type GeneratedFilePlanIssue,
  inspectGeneratedFilePlan,
} from "@civ7/plugin-files/generated-file-plan";

declare const plan: GeneratedFilePlan;
declare const outputRoot: string;
declare const zip: string;

const summary: OperationSummary = await unzipResources({
  projectRoot: outputRoot,
  zip,
  dest: outputRoot + "/extracted",
});
const extracted: string = summary.outputPath;
// @ts-expect-error An archive cannot choose its own output directory.
await unzipResources({ projectRoot: outputRoot, zip });

const inspection = await inspectGeneratedFilePlan(plan, { outputRoot });
if (inspection.kind === "stale") {
  const first: GeneratedFilePlanIssue = inspection.issues[0];
} else {
  // @ts-expect-error Only a stale result contains issues.
  inspection.issues;
}
// @ts-expect-error Applying a plan requires a caller-supplied output root.
await applyGeneratedFilePlan(plan);
