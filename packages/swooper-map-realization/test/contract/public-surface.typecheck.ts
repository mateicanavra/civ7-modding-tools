import type { GeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import type { StudioRunGenerationManifest } from "@civ7/studio-run-workspace";
import {
  buildSwooperCatalogModFilePlan,
  buildSwooperRunGeneratedModFilePlan,
  buildSwooperStudioMapModFilePlan,
} from "@swooper/map-realization";
import type { ValidatedMapConfig } from "@swooper/swooper-physics/standard/map-config";

declare const configs: readonly ValidatedMapConfig[];
declare const manifest: StudioRunGenerationManifest;
buildSwooperCatalogModFilePlan({ configs }) satisfies GeneratedFilePlan;
buildSwooperRunGeneratedModFilePlan(manifest) satisfies GeneratedFilePlan;
buildSwooperStudioMapModFilePlan() satisfies GeneratedFilePlan;

// @ts-expect-error The starter never accepts a Run or saved draft.
buildSwooperStudioMapModFilePlan(manifest);
// @ts-expect-error Only the renderer supplies executable bytes.
buildSwooperCatalogModFilePlan({ configs, mapScripts: [] });
// @ts-expect-error A supplied script cannot replace the program.
buildSwooperRunGeneratedModFilePlan(manifest, "bad script");
// @ts-expect-error A path does not authenticate a request.
buildSwooperRunGeneratedModFilePlan("generation-manifest.json");
// @ts-expect-error The compiler is private.
void import("@swooper/map-realization/src/tools/compiler");
// @ts-expect-error The game adapter is private.
void import("@swooper/map-realization/src/map-script/adapter");
// @ts-expect-error The receipt is build evidence only.
void import("@swooper/map-realization/dist/program.json");
