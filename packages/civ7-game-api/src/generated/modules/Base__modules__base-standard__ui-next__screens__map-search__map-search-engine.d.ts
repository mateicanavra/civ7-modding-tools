/**
 * @file map-search-engine.ts
 * @copyright 2026 Firaxis Games
 * @description Modular Map Search Engine executing one-shot targeted lookups.
 */
import { MatchedPlotData } from "/base-standard/ui-next/screens/map-search/map-search-support.js";
export type MapSearchHandlerInitFunc = () => string[];
export type MapSearchHandlerSearchFunc = (term: string) => number[];
export interface MapSearchHandler {
    init: MapSearchHandlerInitFunc;
    search: MapSearchHandlerSearchFunc;
}
export interface MapSearchEngineOptions {
    onMatchesUpdated?: (matches: MatchedPlotData[]) => void;
}
/**
 * Modular Map Search Engine class managing search handlers and executing one-shot searches.
 */
export declare class MapSearchEngine {
    private timeStart;
    private timeEnd;
    private handlers;
    private handlersToInit;
    private plotHandler;
    private onMatchesUpdated?;
    constructor(plotHandler?: MapSearchHandler, options?: MapSearchEngineOptions);
    /**
     * Place a search term into a handler.
     * @param rawTerm The raw search term to index.
     * @param handler The search handler responsible for the term.
     * @returns The cleaned version of the term if available, otherwise null.
     */
    private indexTerm;
    registerHandler(terms: string[], handler: MapSearchHandler): void;
    /**
     * Initialize all registered handlers and collect search terms.
     * @returns An array of localized terms handled by the engine.
     */
    initializeHandlers(): string[];
    /**
     * Executes a one-shot map search across registered handlers.
     * @param searchValue Comma separated string of search terms.
     * @param filterValue Comma separated string of filter terms.
     * @param appendSearchTerms Whether to append (OR) or intersect (AND) search terms.
     */
    startSearch(searchValue: string, filterValue: string, appendSearchTerms: boolean): void;
    private findPlotsForTerm;
    stopSearch(_searchValue?: string, _filterValue?: string, _appendSearchTerms?: boolean): void;
    clear(): void;
}
/**
 * Handles urban, rural, and city center districts as well as player settlement names.
 */
/**
 * Handles urban, rural, and city center districts as well as player settlement names.
 */
export declare class DistrictsSearchHandler implements MapSearchHandler {
    private buildingToUniqueQuarterMap;
    /**
     * Maps BuildingTypes to their parent UniqueQuarter Name.
     */
    private getBuildingToUniqueQuarterMap;
    /**
     * Find the extant unique constructibles that are accessible to the local player or met civilizations.
     * @returns Set of ConstructibleType strings.
     */
    private getExtantUniques;
    /**
     * Resolves Unique Quarter names accessible to the local player or met civilizations.
     * @returns Array of Unique Quarter names that are accessible for the local player.
     */
    private getAccessibleUniqueQuarterNames;
    init(): string[];
    search(term: string): number[];
}
/**
 * Handles one-shot lookups for City-States (minor civs) and Independent Powers (villages).
 */
export declare class IndependentPowersSearchHandler implements MapSearchHandler {
    private playerId;
    private matchPlotIfRevealed;
    private collectMinorPlayerTerms;
    private collectIndependentPlayerTerms;
    init(): string[];
    search(term: string): number[];
}
/**
 * Handles military, civilian, support, and great person units.
 */
export declare class UnitsSearchHandler implements MapSearchHandler {
    /**
     * Resolves the unit's domain (air, land, naval).
     */
    private getDomainLocKey;
    private getAbilityTerms;
    private getLocalPlayerTraits;
    private getLocalPlayerSyncreticUnits;
    private getUnitTypeLoc;
    init(): string[];
    search(term: string): number[];
}
/**
 * Handles buildings, improvements, wonders, and discoveries.
 */
export declare class ConstructiblesSearchHandler implements MapSearchHandler {
    init(): string[];
    search(term: string): number[];
}
/**
 * Fallback handler: scans map plots for terrain, biomes, resources, yields, and appeal.
 */
export declare class PlotSearchHandler implements MapSearchHandler {
    init(): string[];
    search(term: string): number[];
    private getPlotSearchTerms;
}
