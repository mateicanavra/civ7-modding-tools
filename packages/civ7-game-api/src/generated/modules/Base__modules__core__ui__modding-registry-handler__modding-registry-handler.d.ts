/**
 * @file Modding Registry Handler
 * @copyright 2025, Firaxis Games
 * @description Stores and manages any "mod" elements to add to moddable panels
 */
import { SolidRenderFunction } from "/core/ui-next/components/fxs-solid-component.js";
export interface ModComponentRegistryData {
    componentTag: string;
    parentID: string;
    modSlot?: string;
    attributes?: Record<string, string>;
}
export type SolidModComponentRegistryData = ModComponentRegistryData & {
    renderFunction: SolidRenderFunction;
};
declare class ModdingRegistryManager {
    private modElements;
    private static _Instance;
    static getInstance(): ModdingRegistryManager;
    /**
     * Called by the addon components to register themselves with the manager
     * @param modElementData Data package for registering a mod element
     */
    add(modElementData: ModComponentRegistryData): void;
    addSolidComponent(modElementData: SolidModComponentRegistryData): void;
    /**
     * Called by the panel that modding components attach to
     * @param requestingPanelID Which panel/component is requesting mod elements
     */
    attachModElements(requestingPanelID: string, attributes?: Record<string, string>): void;
    /**
     * Called by the panel that modding components attach to
     * @param requestingPanelID Which panel/component is requesting mod elements
     */
    attachModElementsTo(requestingPanelID: string, modSlot: HTMLElement, attributes?: Record<string, string>): void;
}
export declare const ModdingRegistry: ModdingRegistryManager;
export {};
