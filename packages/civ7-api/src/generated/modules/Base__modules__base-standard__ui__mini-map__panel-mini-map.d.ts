/**
 * @file panel-mini-map.ts
 * @copyright 2021 - 2026, Firaxis Games
 * @description Mini-map panel
 */
import FxsActivatable from "/core/ui/components/fxs-activatable.js";
import Panel from "/core/ui/panel-support.js";
import { MinimapSubpanel } from "/base-standard/ui/mini-map/minimap-support.js";
declare class Subpanel {
    button?: ComponentRoot<FxsActivatable>;
    panel?: MinimapSubpanel;
    container?: HTMLDivElement;
    tag: keyof HTMLElementTagNameMap;
    isCustomContext: boolean;
    constructor(tag: keyof HTMLElementTagNameMap, isCustomContext?: boolean);
}
export declare class PanelMiniMap extends Panel {
    readonly SMALL_SCREEN_MODE_MAX_HEIGHT = 768;
    readonly SMALL_SCREEN_MODE_MAX_WIDTH = 1800;
    readonly MAX_ASPECT_RATIO = 2.2;
    readonly MIN_ASPECT_RATIO = 1;
    private chatPanelState;
    private lensPanelState;
    private subpanels;
    private activeSubpanel;
    private subpanelContainer;
    private readonly gamepadPanelOrder;
    private miniMapChatButton;
    private miniMapLensButton;
    private miniMapRadialButton;
    private miniMapButtonRow;
    private chatPanelNavHelp;
    private radialNavHelpContainer;
    private lensActionNavHelpContainer;
    private toggleLensActionNavHelp;
    private nextSubpanelNavHelpContainer;
    private nextSubpanelActionNavHelp;
    private chatPanel;
    private lensPanel;
    private lensPanelComponent?;
    private chatScreen?;
    private multiplayerChatHandle;
    private readonly miniMapTopContainer;
    private mapHighlight;
    private mapImage;
    private mapLastCursor;
    private lastCursorPos;
    private lastMinimapPos;
    private mapHeight;
    private mapWidth;
    private mapTopBorderTiles;
    private mapBottomBorderTiles;
    private readonly bumperOverrides;
    private showHighlightListener;
    private hideHighlightListener;
    private resizeListener;
    private activeDeviceTypeListener;
    private toggleMiniMapListener;
    private hideMiniMapListener;
    private minimapNavSubpanelListener;
    private navigateInputListener;
    private bumperOverrideListener;
    private minimapImageEngineInputListener;
    private engineInputListener;
    private engineInputCaptureListener;
    private activeLensChangedListener;
    private readonly cursorUpdatedListener;
    private readonly socialPanelOpenedListener;
    private choosersVisible;
    private previousLensPresentation;
    constructor(root: ComponentRoot);
    onInitialize(): void;
    onAttach(): void;
    onDetach(): void;
    private updateLensNavHelpAction;
    private updateSubpanelNavHelp;
    addSubpanel<T extends keyof HTMLElementTagNameMap>(targetClassName: T, tooltipKey: string, iconPath: string, customContext?: boolean): any;
    private onContextOpen;
    private onContextClose;
    private onActiveLensChanged;
    private setMinimapVisibility;
    private panInProgress;
    private onMinimapImageEngineInput;
    private onSocialPanelOpened;
    private onCursorUpdated;
    private onMinimapNavSubpanel;
    getCurrentGamepadSubpanelTag(): string | null;
    openSubpanelByTag(tag: string, force?: boolean): boolean;
    /**
     * Cycles through the gamepad subpanels in the specified direction.
     * @param direction The direction to cycle the subpanel. Use 1 for next and -1 for previous.
     */
    cycleGamepadSubpanel(navAction: InputNavigationAction): void;
    private onNavigateInput;
    private onEngineInput;
    private onEngineInputCapture;
    private updateChatNavHelp;
    private updateMinimapCamera;
    private isOpenRadialButtonVisible;
    private updateRadialButton;
    private updateLensButton;
    private updateRadialNavHelpContainer;
    private onBumperOverride;
    private updateNavHelpVisibility;
    private updateButtonSelectionVisuals;
    private updateLensActionNavHelp;
    private onResize;
    private onActiveDeviceTypeChanged;
    private isScreenSmallMode;
    private createButton;
    private createMinimapChatButton;
    private createMinimapRadialButton;
    closeSubpanels(): void;
    toggleSubpanel(subpanel: Subpanel, force?: boolean): boolean;
    private createChatPanel;
    toggleChatPanel(force?: boolean): boolean;
    toggleLensPanel(force?: boolean): boolean;
    private onHideMiniMap;
    private onShowHighlight;
    private onHideHighlight;
    private onToggleMiniMap;
    private getMapAspectRatio;
}
export {};
