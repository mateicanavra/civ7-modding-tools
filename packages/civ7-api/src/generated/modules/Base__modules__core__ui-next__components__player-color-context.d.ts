import { type PlayerColorVariants } from "/core/ui/utilities/utilities-color.js";
/** Player colors formatted for use in inline styles. */
export interface PlayerColors {
    primary: string;
    secondary: string;
}
/** Pre-calculates and stores inline-style colors for all available players. */
export declare class PlayerColor {
    private readonly variantsByPlayerId;
    constructor();
    /** Gets the pre-calculated color variants for a player. */
    getPlayerColorVariants(playerId?: PlayerId): PlayerColorVariants | undefined;
}
/** Supplies pre-calculated player colors to descendants. */
export declare const PlayerColorContext: any;
/**
 * Gets inline-style player colors for a player ID, or inherited player colors when no ID is provided.
 */
export declare function usePlayerColor(playerId?: PlayerId): PlayerColors;
