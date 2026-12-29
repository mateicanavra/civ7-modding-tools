import type { ParameterSpecRecord } from "/base-standard/scripts/voronoi-types.js";
import { BoundingBox } from "/core/scripts/external/TypeScript-Voronoi-master/src/bounding_box.js";
import { QuadTree } from "/base-standard/scripts/quadtree.js";
import { WrapType } from "/base-standard/scripts/voronoi-types.js";
import { RegionCell } from "/base-standard/scripts/voronoi-utils.js";
import { PrepareContext, Rule, ScoringContext } from "/base-standard/scripts/voronoi_rules/rules-base.js";
export interface RegionIdPos {
    regionId: number;
    regionGroupId: number;
    pos: float2;
}
export declare class RuleNearOtherRegion extends Rule {
    parameterSpecs: ParameterSpecRecord;
    configValues: any;
    name: string;
    description: string;
    private regionConnection;
    private regionConnectionLive;
    private connectionPoints;
    private quadtree;
    private maxDistance;
    static getName(): string;
    static getSchema(): ParameterSpecRecord;
    prepare(ctx: PrepareContext): void;
    notifySelectedCell(regionCell: RegionCell, ctx: ScoringContext): void;
    score(regionCell: RegionCell, ctx: ScoringContext): number;
    buildFromProximity(regions: RegionIdPos[], bounds: BoundingBox, wrap?: WrapType): void;
    addRegionConnection(from: number, to: RegionIdPos): void;
    setQuadTree(quadtree: QuadTree<RegionCell>): void;
}
