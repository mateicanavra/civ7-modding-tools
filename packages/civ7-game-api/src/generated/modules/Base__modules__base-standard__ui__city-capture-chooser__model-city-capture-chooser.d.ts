/**
 * @file model-city-capture.ts
 * @copyright 2024, Firaxis Games
 * @description Data model for city capture panel
 */
import { ComponentID } from "/core/ui/utilities/utilities-component-id.js";
export declare enum DirectiveTypes {
    LIBERATE_FOUNDER = 0,
    LIBERATE_PREVIOUS_OWNER = 1,
    KEEP = 2,
    RAZE = 3,
    LIBERATE_CITY_STATE = 4
}
declare class CityCaptureChooserModel {
    private _cityID;
    private _OnUpdate?;
    private _isJustConqueredFrom;
    private _isBeingRazed;
    private _numWonders;
    constructor();
    set updateCallback(callback: (model: CityCaptureChooserModel) => void);
    updateGate: any;
    set cityID(id: ComponentID | null);
    get cityID(): ComponentID | null;
    get canDisplayPanel(): boolean;
    get isBeingRazed(): boolean;
    get isNotBeingRazed(): boolean;
    get containsWonder(): boolean;
    get numWonders(): number;
    sendDirectiveRequest(directive: DirectiveTypes): void;
    getCanStartResult(directive: DirectiveTypes): OperationResult | undefined;
}
declare const CityCaptureChooser: CityCaptureChooserModel;
export { CityCaptureChooser as default };
