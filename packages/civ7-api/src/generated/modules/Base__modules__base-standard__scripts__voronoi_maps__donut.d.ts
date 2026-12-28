import { VoronoiValidationSettings } from "/base-standard/scripts/hex-map.js";
import { MapSize } from "/base-standard/scripts/voronoi-types.js";
import { SectionSettings, UnifiedContinentsBase, UnifiedContinentsBaseSettings } from "/base-standard/scripts/voronoi_maps/unified-continents-base.js";
export type VoronoiDonutSettings = UnifiedContinentsBaseSettings;
export declare function buildDonutSettings<T extends SectionSettings>(source: T): T;
export declare class VoronoiDonut extends UnifiedContinentsBase<VoronoiDonutSettings> {
    constructor();
    init(hexDims: float2): void;
    getMapDims(size: MapSize, defaultDims?: float2): float2;
    simulateInternal(): void;
    protected getVoronoiValidationSettings(): VoronoiValidationSettings;
    static getName(): string;
    getFilename(): string;
}
