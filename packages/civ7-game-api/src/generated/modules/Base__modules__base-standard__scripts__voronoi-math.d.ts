import { WrapType } from "/base-standard/scripts/voronoi-types.js";
export declare function posMod(n: number, m: number): number;
export declare function hashString(str: string): number;
export declare function schlickBias(v: number, b: number): number;
export declare function schlickInvBias(v: number, invB: number): number;
export declare function gaussian(pos: number, center: number, deviation: number): number;
export declare class Aabb2 {
    min: float2;
    max: float2;
    constructor(min: float2, max: float2);
    clone(): Aabb2;
    contains(pos: float2): boolean;
    get width(): number;
    get height(): number;
    size(): float2;
    distSqToPoint(px: number, py: number): number;
    intersects(other: Aabb2): boolean;
    getWrappedData(pos: float2, wrapType: WrapType): {
        pos: float2;
        signedNearest: float2;
    };
}
