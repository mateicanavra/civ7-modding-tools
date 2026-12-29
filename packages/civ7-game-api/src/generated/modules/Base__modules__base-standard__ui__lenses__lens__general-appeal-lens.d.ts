/**
 * @file general-appeal-lens.ts
 * @copyright 2025, Firaxis Games
 * @description Lens showing different appeals types
 */
import { ILens, MinimapLensEntry } from "/core/ui/lenses/lens-manager.js";
declare class GeneralAppealLens implements ILens {
    activeLayers: any;
    allowedLayers: any;
    presentation: "chooser";
    contextEntries: {
        targetClassName: string;
    }[];
    showInMinimap: MinimapLensEntry;
}
declare global {
    interface LensTypeMap {
        "fxs-general-appeal-lens": GeneralAppealLens;
    }
}
export {};
