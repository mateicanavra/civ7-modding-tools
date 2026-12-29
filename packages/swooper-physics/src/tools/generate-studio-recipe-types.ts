import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { compile } from "json-schema-to-typescript";
import { authoringTargets } from "../authoring/index.js";

/** Keep the Node-only declaration compiler out of the portable authoring entry. */
export function compileTypes(schema: Record<string, unknown>, name: string): Promise<string> {
  return compile(schema, name, {
    bannerComment: "",
    style: { singleQuote: false, semi: true },
  });
}

if (import.meta.main) {
  const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const plan = await authoringTargets.recipeAuthoringMetadata.createPlan(compileTypes);
  await applyGeneratedFilePlan(plan, { outputRoot: packageRoot });
}
