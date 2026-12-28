/**
 * @file map-search-support.ts
 * @copyright 2026 Firaxis Games
 * @description Stateless helper functions and data structures for map search.
 */
export interface MatchedPlotData {
    plot: number;
    count: number;
}
export interface SearchFilterOptions {
    ownedByOthers: boolean;
    notOwned: boolean;
    ownedByMe: boolean;
    nearMyCities: boolean;
}
export interface FilterAndClusterResult {
    filteredPlots: MatchedPlotData[];
    clusteredPlots: Map<number, number>;
}
export interface TermMetadata {
    cleaned: string;
    normalized: string;
    words: Set<string>;
}
export interface CompiledSearchQuery {
    raw: string;
    normalized: string;
    isPhrase: boolean;
}
/**
 * Transliterates accented and non-English Latin characters to ASCII equivalents.
 * Strips combining diacritical marks (Unicode range 0x0300 - 0x036F) without regex.
 *
 * Example: foldToAscii("Đại Việt") -> "Dai Viet"
 */
export declare function foldToAscii(str: string): string;
/**
 * Strips [icon:...], parenthetical qualifiers, and normalizes whitespace without regex.
 */
export declare function cleanString(str: string): string;
/**
 * Strips outer quotes, converts delimiters/hyphens to spaces, folds non-English
 * characters to ASCII, and lowercases without regex.
 */
export declare function normalize(str: string): string;
/**
 * Retrieves or builds complete term metadata, caching across raw keys, composed strings, and clean strings.
 */
export declare function getTermMetadata(key: string): TermMetadata;
/**
 * Returns the cleaned localized display string for UI and search criteria.
 */
export declare function cleanTerm(key: string): string;
/**
 * Splits search input by commas, ignoring commas enclosed within double quotes without regex.
 */
export declare function splitSearchTerms(input: string): string[];
/**
 * Compiles a raw query term into normalized matching criteria without regex.
 */
export declare function compileSearch(term: string): CompiledSearchQuery;
export declare function isCompiledTermMatchSimple(plotTerms: string[], query: CompiledSearchQuery): boolean;
/**
 * Matches target terms against compiled query criteria across localized strings.
 */
export declare function isCompiledTermMatch(plotTerms: string[], query: CompiledSearchQuery): boolean;
/**
 * Filters and clusters matched plots based on ownership and proximity to the player's cities.
 */
export declare function filterAndClusterPlots(matched: MatchedPlotData[], filters: SearchFilterOptions): FilterAndClusterResult;
/**
 * Resolves all search terms associated with a given map route definition.
 * Routes requiring a Rail Station (e.g., Prussia's "Staatseisenbahn") inherits
 * the base Railroad localized name.
 */
export declare function getRouteSearchTerms(routeDef: RouteDefinition): string[];
