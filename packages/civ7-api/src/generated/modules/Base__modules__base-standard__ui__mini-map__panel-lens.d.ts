/**
 * @file panel-lens.ts
 * @copyright 2021 - 2026, Firaxis Games
 * @description Lens panel and lens button components
 */
import { LensLayerName } from "/core/ui/lenses/lens-manager.js";
import { MinimapSubpanel } from "/base-standard/ui/mini-map/minimap-support.js";
export declare class LensPanel extends MinimapSubpanel {
    private lensPanel;
    private readonly lensRadioButtonContainer;
    private readonly layerCheckboxContainer;
    private layerElementMap;
    private onLensLayerEnabledListener;
    private onLensLayerDisabledListener;
    private navigateInputListener;
    inputContext: () => any;
    constructor(root: ComponentRoot);
    onInitialize(): void;
    onAttach(): void;
    onDetach(): void;
    onReceiveFocus(): void;
    onLoseFocus(): void;
    createShowMinimapCheckbox(): any;
    createLayerCheckbox(caption: string, layerType: LensLayerName, tooltip?: string): void;
    private createLensButton;
    private onLensLayerEnabled;
    private onLensLayerDisabled;
    private onNavigateInput;
}
declare global {
    interface HTMLElementTagNameMap {
        "lens-panel": ComponentRoot<LensPanel>;
    }
}
