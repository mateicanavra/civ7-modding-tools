import { join } from "node:path";
import { buildStudioControllerModFilePlan } from "@civ7/map-realization";
import { applyGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { STUDIO_RUN_MOD_ID } from "@civ7/studio-run-workspace";

// Exercise the install plan with distinct opaque UI bytes. The shell and game
// peers execute the emitted Controller independently of this disposable tree.
export function controllerPlan() {
  return buildStudioControllerModFilePlan({
    shell: "// existing shell UI",
    game: "// existing game UI",
  });
}

export async function installDraftController(mods: string) {
  const outputRoot = join(mods, STUDIO_RUN_MOD_ID);
  await applyGeneratedFilePlan(controllerPlan(), { outputRoot });
  return outputRoot;
}
