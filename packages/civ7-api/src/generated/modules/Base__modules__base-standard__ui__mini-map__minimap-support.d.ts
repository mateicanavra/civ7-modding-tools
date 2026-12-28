/**
 * @file minimap-support.ts
 * @copyright 2026, Firaxis Games
 * @description Shared subpanel base classes, events, and types for the mini-map system
 */
import Panel from "/core/ui/panel-support.js";
export declare class MinimapSubpanel extends Panel {
    constructor(root: ComponentRoot);
    close(): void;
}
export declare const SubpanelCloseEventName: string;
export declare class SubpanelCloseEvent extends CustomEvent<{
    tag: string;
}> {
    constructor(tag: string);
}
export declare const MinimapNavEventName: "minimap-cycle-subpanel";
export declare class MinimapNavEvent extends CustomEvent<{
    direction: InputNavigationAction.NEXT | InputNavigationAction.PREVIOUS;
}> {
    constructor(direction: InputNavigationAction.NEXT | InputNavigationAction.PREVIOUS);
}
export declare const BumperOverrideEventName: "minimap-bumper-override";
export declare class BumperOverrideEvent extends CustomEvent<{
    active: boolean;
    source: string;
}> {
    constructor(active: boolean, source: string);
}
export declare const ToggleMiniMapEventName: "toggle-mini-map-event";
export declare class ToggleMiniMapEvent extends CustomEvent<{
    value: boolean;
}> {
    constructor(value: boolean);
}
export declare const HideMiniMapEventName: "hide-mini-map-event";
export declare class HideMiniMapEvent extends CustomEvent<{
    value: boolean;
}> {
    constructor(value: boolean);
}
declare global {
    interface HTMLElementEventMap {
        [SubpanelCloseEventName]: SubpanelCloseEvent;
        [MinimapNavEventName]: MinimapNavEvent;
        [BumperOverrideEventName]: BumperOverrideEvent;
        [ToggleMiniMapEventName]: ToggleMiniMapEvent;
        [HideMiniMapEventName]: HideMiniMapEvent;
    }
}
