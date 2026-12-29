import { VoronoiValidationSettings } from "/base-standard/scripts/hex-map.js";
import { RegionCell } from "/base-standard/scripts/voronoi-utils.js";
import { SectionSettings, UnifiedContinentsBase, UnifiedContinentsBaseSettings } from "/base-standard/scripts/voronoi_maps/unified-continents-base.js";
export type VoronoiContinentsSettings = UnifiedContinentsBaseSettings;
export declare function buildContinentsSettings<T extends SectionSettings>(source: T): T;
export declare class VoronoiContinents extends UnifiedContinentsBase<VoronoiContinentsSettings> {
    constructor();
    init(hexDims: float2): void;
    simulateInternal(): void;
    protected getVoronoiValidationSettings(): VoronoiValidationSettings;
    protected getPlayerLandmassFromCell(cell: RegionCell): number;
    static getName(): string;
    getFilename(): string;
}
