import { HexMap } from "/base-standard/scripts/hex-map.js";
export declare const historicalStartLocations: Record<string, float2>;
export declare function assignRandomStartPositions(hexMap: HexMap): number[];
export declare function assignHistoricalStartPositions(mapDims: {
    width: number;
    height: number;
}, bFlipX: boolean, bFlipY: boolean): number[];
