import {
  buildMapPackFilePlan,
  buildStudioControllerModFilePlan,
  buildSwooperCatalogModFilePlan,
  mapHosts,
} from "@civ7/map-realization";
import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import type { StudioRunGenerationManifest } from "@civ7/studio-run-workspace";
import type { ValidatedMapConfig } from "@swooper/swooper-physics/standard/map-config";

const run = mapHosts[0]!.draft.plan;
declare const configs: readonly ValidatedMapConfig[];
declare const manifest: StudioRunGenerationManifest;
declare const members: readonly MapConfigEnvelope[];
const pack = { id: "atlas", version: 1, name: "Atlas", description: "Maps", authors: "Team" };
buildMapPackFilePlan({ module: pack, configs: members }) satisfies GeneratedFilePlan;
// @ts-expect-error A pack cannot substitute scripts for selected programs.
buildMapPackFilePlan({ module: pack, configs: members, mapScripts: [] });
// @ts-expect-error A pack needs complete envelopes, not catalog lookup keys.
buildMapPackFilePlan({ module: pack, configs: ["swooper-earthlike"] });
buildSwooperCatalogModFilePlan({ configs }) satisfies GeneratedFilePlan;
run(manifest) satisfies GeneratedFilePlan;
// @ts-expect-error The Controller must ship both native UI modules.
buildStudioControllerModFilePlan({ shell: "shell" });
buildStudioControllerModFilePlan({ shell: "shell", game: "game" }) satisfies GeneratedFilePlan;

// @ts-expect-error The starter never accepts a Run or saved draft.
buildStudioControllerModFilePlan(manifest);
// @ts-expect-error Only the renderer supplies executable bytes.
buildSwooperCatalogModFilePlan({ configs, mapScripts: [] });
// @ts-expect-error A supplied script cannot replace the program.
run(manifest, "bad script");
// @ts-expect-error A path does not authenticate a request.
run("generation-manifest.json");
// @ts-expect-error The compiler is private.
void import("@civ7/map-realization/src/tools/compiler");
// @ts-expect-error The game adapter is private.
void import("@civ7/map-realization/src/map-script/adapter");
// @ts-expect-error The receipt is build evidence only.
void import("@civ7/map-realization/dist/program.json");
