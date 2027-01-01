import type { MapConfigEnvelope } from "@civ7/mapgen-config";
import type { BrowserRunInitialSetup, BrowserRunnerInputs } from "@/browser-runner/protocol";

declare const initialSetup: BrowserRunInitialSetup;
declare const canonicalConfig: MapConfigEnvelope;
declare function preview(request: BrowserRunnerInputs): void;

preview({ initialSetup, canonicalConfig });
// @ts-expect-error Settings alone cannot select an executable.
preview({ initialSetup, recipeId: "standard", pipelineConfig: canonicalConfig.config });
// @ts-expect-error A second product identity cannot override the document.
preview({ initialSetup, canonicalConfig, recipeId: "other" });
