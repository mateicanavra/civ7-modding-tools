import { QuadTree } from "/base-standard/scripts/quadtree.js";
import { RegionType } from "/base-standard/scripts/voronoi-types.js";
import { RegionCell, WrapDistOptions } from "/base-standard/scripts/voronoi-utils.js";
import type { Rule, ScoringContext } from "/base-standard/scripts/voronoi_rules/rules-base.js";
export declare abstract class VoronoiRegion {
    name: string;
    id: number;
    groupId: number;
    type: RegionType;
    maxArea: number;
    playerAreas: number;
    color: float3;
    seedLocation: float2;
    latestAddedCell: RegionCell | null;
    ruleSetKey?: string;
    minOrder: number;
    accumulatedCellCount: number;
    private considerationHeap;
    private latestScorePairId;
    private nextScorePairId;
    private cycle;
    private dynamicRules;
    private staticRules;
    private staticScores;
    private scoringContext;
    private quadTree;
    private accumulatedArea;
    constructor(name: string, id: number, groupId: number, type: RegionType, maxArea: number, playerAreas: number);
    abstract setRegionIdForCell(cell: RegionCell, id: number, scoringContext: ScoringContext): void;
    abstract getRegionIdForCell(cell: RegionCell): number;
    abstract isCellClaimed(cell: RegionCell): boolean;
    pushConsideration(cellId: number, score: number): void;
    prepareGrowth(regionCells: RegionCell[], regions: VoronoiRegion[], rules: Record<string, Rule>, worldDims: float2, wrap: WrapDistOptions): void;
    growStep(): boolean;
    logStats(): void;
    private scoreCell;
    scoreSingleCell(regionCell: RegionCell): number;
    SetQuadTree(quadtree: QuadTree<RegionCell>): void;
}
export declare class LandmassRegion extends VoronoiRegion {
    setRegionIdForCell(cell: RegionCell, id: number, _scoringContext: ScoringContext): void;
    getRegionIdForCell(cell: RegionCell): number;
    isCellClaimed(cell: RegionCell): boolean;
}
