/**
 * @file map-search-history.ts
 * @copyright 2026 Firaxis Games
 * @description Provides search history across play sessions.
 */
export declare class MapSearchHistory {
    private catalog;
    private ring;
    private searches;
    constructor(playerId: PlayerId);
    /**
     * Read catalog and populate the ring buffer with search history.
     */
    private readHistory;
    /**
     * Write the current ring buffer state to the catalog.
     */
    private writeHistory;
    /**
     * Add a search value to the history.
     */
    save(query: string): void;
    /**
     * Obtain the history of items searched for, most recent first.
     * If there are duplicate entries, the most recent one is kept.
     * @returns An array of search history strings.
     */
    getHistory(): string[];
}
