import { studioDraftSetup } from "@civ7/mapgen-game/setup";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { authoringTargets, projectSwooperMapConfigCatalog } from "../authoring/index.js";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

async function main(): Promise<void> {
  const configs = projectSwooperMapConfigCatalog();
  const plan = authoringTargets.mapCatalogMetadata.createPlan(configs, studioDraftSetup);
  await applyGeneratedFilePlan(plan, { outputRoot: packageRoot });
  console.log(`Generated ${configs.length} Studio catalog map configs from catalog membership.`);
}

if (import.meta.main) {
  await main();
}
