import type { ParameterSpecRecord } from "/base-standard/scripts/voronoi-types.js";
import { PlateGenerator } from "/base-standard/scripts/voronoi_generators/plate-generator.js";
import { RegionCell } from "/base-standard/scripts/voronoi-utils.js";
import { PrepareContext, Rule, ScoringContext } from "/base-standard/scripts/voronoi_rules/rules-base.js";
export declare class RuleNearPlateBoundary extends Rule {
    parameterSpecs: ParameterSpecRecord;
    configValues: any;
    name: string;
    description: string;
    isStatic: boolean;
    private m_plateBoundaries;
    static getName(): string;
    static getSchema(): ParameterSpecRecord;
    init(plateGenerator: PlateGenerator): void;
    prepare(_ctx: PrepareContext): void;
    score(regionCell: RegionCell, _ctx: ScoringContext): number;
}
