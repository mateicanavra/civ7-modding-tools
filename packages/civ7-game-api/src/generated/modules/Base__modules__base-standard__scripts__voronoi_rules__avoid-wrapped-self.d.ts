import type { ParameterSpecRecord } from "/base-standard/scripts/voronoi-types.js";
import { RegionCell } from "/base-standard/scripts/voronoi-utils.js";
import { PrepareContext, Rule, ScoringContext } from "/base-standard/scripts/voronoi_rules/rules-base.js";
export declare class RuleAvoidWrappedSelf extends Rule {
    parameterSpecs: ParameterSpecRecord;
    configValues: any;
    name: string;
    description: string;
    private quadTrees;
    private m_minDistance;
    private m_maxDistance;
    private m_minDistanceSq;
    private m_maxDistanceSq;
    prepare(_ctx: PrepareContext): void;
    notifySelectedCell(cell: RegionCell, ctx: ScoringContext): void;
    static getName(): string;
    static getSchema(): ParameterSpecRecord;
    score(regionCell: RegionCell, ctx: ScoringContext): number;
}
