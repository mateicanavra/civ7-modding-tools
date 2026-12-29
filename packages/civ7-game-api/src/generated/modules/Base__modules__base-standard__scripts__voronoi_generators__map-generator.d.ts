import type { ConfigValueRecord } from "/base-standard/scripts/voronoi-types.js";
import { Diagram } from "/core/scripts/external/TypeScript-Voronoi-master/src/diagram.js";
import { GeneratorSchema, GeneratorSettingRecord, MapSize, RuleConfigValueRecord, RulesSchema, WrapType } from "/base-standard/scripts/voronoi-types.js";
import { PlateGenerator } from "/base-standard/scripts/voronoi_generators/plate-generator.js";
import { kdTree } from "/base-standard/scripts/kd-tree.js";
import { LandmassRegion } from "/base-standard/scripts/voronoi-region.js";
import { RegionCell, WrapDistOptions } from "/base-standard/scripts/voronoi-utils.js";
import { Rule } from "/base-standard/scripts/voronoi_rules/rules-base.js";
export declare enum GeneratorType {
    Continent = 0
}
export type MapGeneratorConstructor = new () => MapGenerator;
export declare const ruleDefaults: {
    weight: number;
    isActive: boolean;
};
export declare function resolveRuleConfig(cfg: RulesSchema<string>): RuleConfigValueRecord;
export declare abstract class MapGenerator {
    protected m_generatorSettings: GeneratorSettingRecord;
    protected m_regionCells: RegionCell[];
    protected m_diagram: Diagram;
    protected m_worldDims: float2;
    protected m_hexDims: float2;
    protected m_mapSizeType: MapSize;
    protected m_wrap: WrapType;
    protected m_kdTree: kdTree<RegionCell>;
    protected m_wrapDistOpts: WrapDistOptions;
    abstract getType(): GeneratorType;
    abstract getRules(): Readonly<Record<string, Record<string, Rule>>>;
    abstract getLandmasses(): readonly LandmassRegion[];
    abstract getPlateGenerator(): PlateGenerator;
    abstract simulate(): void;
    abstract getSchema(): GeneratorSchema;
    init(worldDims: float2, diagram: Diagram, hexDims: float2, wrap?: WrapType): void;
    logSettings(): void;
    static buildDefaultSettings(nodes: GeneratorSchema): ConfigValueRecord;
    private initializeRules;
    getRegionCells(): readonly RegionCell[];
    getKdTree(): Readonly<kdTree<RegionCell>>;
    getSettings(): GeneratorSettingRecord;
    setSettings(generatorSettings: GeneratorSettingRecord): void;
    getDiagram(): Diagram;
}
