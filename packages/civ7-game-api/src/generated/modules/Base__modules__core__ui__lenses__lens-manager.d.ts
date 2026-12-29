/**
 * @file lens-manager.ts
 * @copyright 2022-2026, Firaxis Games
 * @description Central manager object for lenses used by other scripts to toggles lenses and layers.
 */
import type { PushProperties } from "/core/ui/context-manager/context-manager.js";
declare global {
    /**
     * Lenses need to define a new entry for each lens
     *
     * Example: 'fxs-default-layer' : DefaultLens
     *
     * !DON'T FORGET to also include the reference in index.d.ts!
     * */
    interface LensTypeMap {
    }
}
export type LensName = keyof LensTypeMap extends never ? string : keyof LensTypeMap;
/**
 * A lens panel intended to use with the Context Manager.
 */
export interface LensPanelContextEntry {
    targetClassName: string;
    properties?: PushProperties;
}
/**
 * Controls what HUD elements, if any, should be hidden when this lens is active.
 * None - no changes to hud.
 * Legend - Subsystem Panel, Quest Tracker are hidden. NOTE: Minimap is hidden if vertical resolution < 1080p.
 * Chooser - Subsystem Panel, Quest Tracker, and Minimap are hidden.
 */
export type LensUIPresentationType = "none" | "legend" | "chooser";
/**
 * Defines metadata for a lens entry to be shown in the minimap panel.
 * Lenses can optionally provide this to appear as buttons in the minimap UI.
 */
export interface MinimapLensEntry {
    /** Localization key for the button label (e.g., "LOC_UI_MINI_MAP_SETTLER") */
    labelKey: string;
    /** Optional tooltip string. */
    tooltipKey?: string;
    /** Display order for buttons (lower values appear leftmost; use increments of 10 for moddability) */
    sortOrder: number;
}
/**
 * Defines metadata for a lens layer entry to be shown as a checkbox in the minimap panel.
 * Layers can optionally provide this to appear as toggles in the minimap UI.
 */
export interface MinimapLayerEntry {
    /** Localization key for the checkbox label (e.g., "LOC_UI_MINI_MAP_HEX_GRID") */
    labelKey: string;
    /** Optional tooltip localization key (e.g., "LOC_UI_MINI_MAP_CONQUEST_TOOLTIP") */
    tooltipKey?: string;
    /** Display order for checkboxes (lower values appear first; use increments of 10 for moddability) */
    sortOrder: number;
}
export interface ILens {
    /** Type enum for the layers this lens activates */
    activeLayers: Set<LensLayerName>;
    /** Type enum for the layers this lens allows to be enabled while it's active */
    allowedLayers: Set<LensLayerName>;
    /** Flag whether to skip caching enabled layers, in cases where this may be different from active layers. */
    skipCachingEnabledLayers?: boolean;
    /**
     * Flag whether or not to blend enabled layers when transitioning from one lens to another.
     * If undefined, assume blending.
     */
    blendEnabledLayersOnTransition?: boolean;
    /** Stores the layers that were enabled last time this lens was active so we can enable those layers again */
    lastEnabledLayers?: Set<LensLayerName>;
    /** Stores the player id that has the last enabled layers. */
    lastEnabledLayersPlayerID?: PlayerId;
    /** @deprecated Use presentation instead. */
    hasLegend?: boolean;
    /** UI presentation shown while this lens is active. */
    presentation?: LensUIPresentationType;
    /** Context-manager driven UI entries that should be present while the lens is active. */
    contextEntries?: readonly LensPanelContextEntry[];
    /** If true, this lens will query the user config settings. Likely only default-lens.ts */
    useUserConfig?: boolean;
    /** Metadata for displaying this lens as a button in the minimap panel (undefined = not shown) */
    showInMinimap?: MinimapLensEntry;
}
declare global {
    /**
     * Lens layers need to define a new entry for each layer
     * @example: 'fxs-hexgrid-layer' : HexGridLensLayer
     **/
    interface LensLayerTypeMap {
    }
}
export type LensLayerName = keyof LensLayerTypeMap;
export interface ILensLayer {
    /** Called when a layer is first registered */
    initLayer(): void;
    /** Called when a layer is applied */
    applyLayer(): void;
    /** Called when a layer is removed */
    removeLayer(): void;
    /** Called if present to determine the option name of a lens layer */
    getOptionName?(): string;
    /** Metadata for displaying this layer as a checkbox in the minimap panel (undefined = not shown) */
    showInMinimap?: MinimapLayerEntry;
}
export declare const LensLayerEnabledEventName: "lens-event-layer-enabled";
export declare const LensLayerDisabledEventName: "lens-event-layer-disabled";
type LensLayerEventName = typeof LensLayerEnabledEventName | typeof LensLayerDisabledEventName;
/**
 * LensLayerEvent is fired when a lens layer is enabled or disabled
 */
export declare class LensLayerEvent extends CustomEvent<{
    layer: LensLayerName;
}> {
    constructor(name: LensLayerEventName, layer: LensLayerName);
}
export declare const LensActivationEventName: "lens-event-active-lens";
export interface LensActivationEventDetail {
    prevLens: LensName | undefined;
    activeLens: LensName;
    presentation: LensUIPresentationType;
    /** @deprecated Use presentation instead. */
    hasLegend?: boolean;
}
/**
 * LensActivationEvent is fired when a lens is activated
 */
export declare class LensActivationEvent extends CustomEvent<LensActivationEventDetail> {
    constructor(prevLens: LensActivationEventDetail["prevLens"], activeLens: LensActivationEventDetail["activeLens"], presentation: LensActivationEventDetail["presentation"]);
}
declare global {
    interface WindowEventMap {
        [LensActivationEventName]: LensActivationEvent;
    }
}
export interface LensToggleOptions {
    force?: boolean;
    serialize?: boolean;
}
/** Returns the lens to activate for a given unit, if any, when that unit is selected. */
export type UnitLensSelector = (unit: Unit) => LensName | null | undefined | "";
declare class LensManagerSingleton {
    private catalogs;
    private currentCatalog;
    private playerID;
    private showDebugInfo;
    private lenses;
    private layers;
    private previousLens;
    private unitLensSelectors;
    private activeContextEntries;
    private ownedContextEntries;
    private activeLensGetter;
    private activeLensSetter;
    private get activeLens();
    private set activeLens(value);
    constructor();
    private enabledLayers;
    private reconcileLensPanels;
    registerLens(lensType: LensName, lens: ILens): void;
    /**
     * Register a function that determines if a specific lens should be used while that unit is selected.
     * Selectors are run from highest priority to lowest.  If two selectors are the same priority, then order of registration.
     * The first selector to return a lens is used.
     */
    registerUnitLensSelector(selector: UnitLensSelector, priority?: number): void;
    /**
     * Unregister a previously registered unit lens selector.
     * This is typically only done during hot module reloads but can in theory be done at any time.
     */
    unregisterUnitLensSelector(selector: UnitLensSelector): void;
    /** Returns the lens the registered selectors resolve for this unit, or undefined if none match. */
    getLensForUnit(unit: Unit): LensName | null;
    registerLensLayer(layerType: LensLayerName, layer: ILensLayer): void;
    /**
     * Get all lenses that should be shown as buttons in the minimap, sorted by display order.
     * @returns Array of lenses with minimap configuration, sorted by sortOrder ascending.
     */
    getMinimapLenses(): {
        lensName: LensName;
        entry: MinimapLensEntry;
    }[];
    /**
     * Get all layers that should be shown as checkboxes in the minimap, sorted by display order.
     * @returns Array of layers with minimap configuration, sorted by sortOrder ascending.
     */
    getMinimapLayers(): {
        layerName: LensLayerName;
        entry: MinimapLayerEntry;
    }[];
    getActiveLens(): LensName;
    setActiveLens(type: LensName): boolean;
    restorePreviousLens(): void;
    getActiveLayers(lens: ILens): Set<keyof LensLayerTypeMap>;
    enableLayers(layerTypes: Set<LensLayerName>): void;
    enableLayer(layerType: LensLayerName): boolean;
    disableLayer(layerType: LensLayerName): boolean;
    getLayerOption(layerType: LensLayerName): string;
    /**
     * toggleLayer toggles a layer on or off
     *
     * @param layerType The name of layer to toggle
     * @param force If true, forces the layer to be enabled. If false, forces the layer to be disabled. If undefined, toggles the layer.
     *
     * @returns true if the layer was toggled, false if the layer was already in the desired state
     */
    toggleLayer(layerType: LensLayerName, options?: LensToggleOptions): boolean;
    isLayerEnabled(layerType: LensLayerName): boolean;
    /**
     * Returns the serialized state of the lens layer, if one exists.
     * @param layerType Name of the layer to look up.
     * @returns true if set to enabled, false if disabled, or undefined if no entry.
     */
    private getSerializedState;
    private readTrackedLayer;
    private writeTrackedLayer;
    private writeEnabledLayers;
    private getEnabledLayers;
    private resetLayersFromSerialize;
    private onLocalPlayerChanged;
}
declare const LensManager: LensManagerSingleton;
export declare function registerUnitLensSelector(selector: UnitLensSelector, priority?: number): void;
export declare function unregisterUnitLensSelector(selector: UnitLensSelector): void;
export default LensManager;
