export type SnowThresholds = [
    number,
    number,
    number
];
export declare class SnowGenConfig {
    /** The latitude at which snow starts appearing in the northern hemisphere. */
    snowLatitudeNorth: number;
    /** The latitude at which snow starts appearing in the southern hemisphere. */
    snowLatitudeSouth: number;
    /** Snow weight chances for light, medium, and heavy snow. */
    snowThresholds: SnowThresholds;
    /** Random +/- snow density for a given latitude */
    snowDensityVariation: number;
}
export declare function generateSnowRegion(mapWidth: number, startRow: number, endRow: number, snowThresholds: SnowThresholds, snowDensityVariation: number): void;
/** This function generates "permanent" snow effects on the map.
 *
 */
export declare function generateSnow(mapWidth: number, mapHeight: number, config?: SnowGenConfig): void;
/** Debug function to display the snow distribution to the log */
export declare function dumpPermanentSnow(iWidth: number, iHeight: number): void;
