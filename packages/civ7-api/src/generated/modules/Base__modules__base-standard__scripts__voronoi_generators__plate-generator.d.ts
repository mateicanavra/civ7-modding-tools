/**
 * Plate Generator for Voronoi-based tectonic plates.
 */
import { Diagram } from "/core/scripts/external/TypeScript-Voronoi-master/src/diagram.js";
import { kdTree, WrappedKdTree } from "/base-standard/scripts/kd-tree.js";
import { VoronoiRegion } from "/base-standard/scripts/voronoi-region.js";
import { GeneratorSchema, GeneratorSettingRecord, RegionType, WrapType } from "/base-standard/scripts/voronoi-types.js";
import { RegionCell } from "/base-standard/scripts/voronoi-utils.js";
import { Rule, ScoringContext } from "/base-standard/scripts/voronoi_rules/rules-base.js";
export declare class PlateRegion extends VoronoiRegion {
    m_movement: float2;
    m_rotation: number;
    constructor(name: string, id: number, type: RegionType, maxArea: number);
    setRegionIdForCell(cell: RegionCell, id: number, _scoringContext: ScoringContext): void;
    getRegionIdForCell(cell: RegionCell): number;
    isCellClaimed(cell: RegionCell): boolean;
}
export declare class PlateBoundary {
    pos: float2;
    normal: float2;
    plateSubduction: number;
    plateSliding: number;
    id1: number;
    id2: number;
}
export declare const PlateBoundaryPosGetter: (data: PlateBoundary) => {
    x: any;
    y: any;
};
export declare const plateGeneratorSchema: GeneratorSchema;
export interface PlateSettings extends GeneratorSettingRecord {
    factor: number;
    curvePower: number;
    linearStrength: number;
    plateRotationMultiple: number;
}
export interface SharedPlateCellDomain {
    kind: "shared";
    cells: RegionCell[];
    kdTree: kdTree<RegionCell>;
}
export interface UniquePlateCellDomain {
    kind: "unique";
    cellCount: number;
}
export interface PlateGenerationResult {
    cells: RegionCell[];
    regions: PlateRegion[];
    boundaries: kdTree<PlateBoundary>;
    kdTree: kdTree<RegionCell>;
    diagram: Diagram | undefined;
}
export declare class PlateGenerator {
    private m_plateSettingsSchema;
    private m_settings;
    private m_rules;
    private m_plateBoundaries;
    private m_recentResult;
    private m_worldDims;
    private m_wrap;
    constructor(schema: typeof plateGeneratorSchema);
    init(settings: PlateSettings, rules: Record<string, Rule>, worldDims: float2, wrap: WrapType): void;
    getSchema(): GeneratorSchema;
    getSettings(): PlateSettings;
    getPlateBoundaries(): WrappedKdTree<PlateBoundary>;
    getResult(): PlateGenerationResult | null;
    generate(domain: SharedPlateCellDomain | UniquePlateCellDomain): PlateGenerationResult;
    private choosePlateToGrow;
    projectPlateToCells(plateKdTree: kdTree<RegionCell>, cells: RegionCell[]): void;
}
