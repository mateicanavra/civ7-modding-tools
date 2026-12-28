/**
 * @file unit-list-model.ts
 * @copyright 2026, Firaxis Games
 * @description Manages all of the data and logic for the unit list
 */
import { ComponentID } from "/core/ui/utilities/utilities-component-id.js";
export interface UnitEntryData {
    id: ComponentID;
    armyId: ComponentID;
    parentUnitId: ComponentID | null;
    type: UnitType;
    coreClass: string;
    typeName: string;
    unitTypeName: string;
    name: string;
    tier: number;
    promotions: number;
    timeoutReturn: number;
    reinforcementTime: number;
    damage: number;
    maxDamage: number;
    canMove: boolean;
    movesRemaining: number;
    maxMoves: number;
    statusIcon: string;
    statusName: string;
    statusDescription: string;
    actions: UnitAction[];
    isOnMap: boolean;
    location: float2;
    isSelectValid: boolean;
    isCommander: boolean;
    packedUnits: ComponentID[];
    textSearchSnippet: string;
    textSearch: string;
}
export interface ArmyEntryData {
    id: ComponentID;
    commanderId: ComponentID;
    packedUnits: ComponentID[];
}
export interface UnitListData {
    units: UnitEntryData[];
    armies: ArmyEntryData[];
}
declare enum UnitActionCategory {
    OPERATION = 0,
    COMMAND = 1
}
export interface UnitAction {
    category: UnitActionCategory;
    type: string;
    icon: string;
    name: string;
    description: string;
    callback: Function;
}
export declare const UnitListModelContext: any;
export declare const useUnitListModel: () => any;
export {};
