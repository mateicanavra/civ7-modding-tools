import type { ParameterSpecRecord } from "/base-standard/scripts/voronoi-types.js";
import { RegionCell } from "/base-standard/scripts/voronoi-utils.js";
import { Rule, ScoringContext } from "/base-standard/scripts/voronoi_rules/rules-base.js";
export declare class RuleNearRegionSeed extends Rule {
    parameterSpecs: ParameterSpecRecord;
    configValues: any;
    name: string;
    description: string;
    isStatic: boolean;
    static getName(): string;
    static getSchema(): ParameterSpecRecord;
    score(regionCell: RegionCell, ctx: ScoringContext): number;
}
