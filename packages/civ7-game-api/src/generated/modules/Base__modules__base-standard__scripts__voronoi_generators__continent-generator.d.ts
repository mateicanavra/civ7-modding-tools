import type { RulesSchema } from "/base-standard/scripts/voronoi-types.js";
import type { PlateGenerator, PlateRegion } from "/base-standard/scripts/voronoi_generators/plate-generator.js";
/**
 * Continent Generator for Voronoi-based landmasses.
 */
import { ConfigValueRecord, GeneratorSchema, GeneratorSettingRecord, RuleConfigValueRecord } from "/base-standard/scripts/voronoi-types.js";
import { PlateSettings } from "/base-standard/scripts/voronoi_generators/plate-generator.js";
import { LandmassRegion } from "/base-standard/scripts/voronoi-region.js";
import { GeneratorType, MapGenerator } from "/base-standard/scripts/voronoi_generators/map-generator.js";
import { Rule } from "/base-standard/scripts/voronoi_rules/rules-base.js";
export interface GeneratorPlateSettings extends PlateSettings {
    useUniqueVoronoi: number;
    voronoiCellRatio: number;
}
export interface LandmassSettings extends GeneratorSettingRecord {
    enabled: boolean;
    groupId: number;
    size: number;
    variance: number;
    xPos: number;
    yPos: number;
    erosionPercent: number;
    erosionTime: number;
    erosionRandomness: number;
    playerAreas: number;
    coastalIslands: number;
    coastalIslandsMinDistance: number;
    coastalIslandsMaxDistance: number;
    coastalIslandsSize: number;
    coastalIslandsSizeVariance: number;
    ruleSetKey: string | undefined;
}
export interface IslandSettings extends GeneratorSettingRecord {
    factor: number;
    minSize: number;
    maxSize: number;
    totalSize: number;
    variance: number;
    poleDistance: number;
    meridianDistance: number;
    landmassDistance: number;
    islandDistance: number;
    erosionPercent: number;
    erosionTime: number;
    erosionRandomness: number;
}
export interface MountainSettings extends GeneratorSettingRecord {
    percent: number;
    variance: number;
    randomize: number;
}
export interface VolcanoSettings extends GeneratorSettingRecord {
    percent: number;
    variance: number;
    randomize: number;
}
export interface ContinentGeneratorSettings extends GeneratorSettingRecord {
    plate: GeneratorPlateSettings;
    landmass: LandmassSettings[];
    island: IslandSettings;
    mountain: MountainSettings;
    volcano: VolcanoSettings;
}
type ContinentRuleCategories = "Plates" | (string & {}) | "Coastal Islands" | "Islands" | "Erosion" | "Mountains" | "Volcanoes" | "Elevation";
export declare const continentGeneratorSchema: GeneratorSchema;
export declare const continentGeneratorRulesSettings: RulesSchema<ContinentRuleCategories>;
export declare class ContinentGenerator extends MapGenerator {
    private m_generatorSettingsSchema;
    private m_ruleSettings;
    private m_landmassRegions;
    private m_landmassQuadtree;
    private m_landmassRuleSetNames;
    private m_plateGenerator;
    private m_plateRegions;
    protected m_rules: Record<ContinentRuleCategories, Record<string, Rule>>;
    constructor(generatorSchema: typeof continentGeneratorSchema, rulesSettings: typeof continentGeneratorRulesSettings, landmassRuleSetNames?: readonly string[]);
    getDefaultGeneratorSettings(): ConfigValueRecord;
    getDefaultRuleSettings(): RuleConfigValueRecord;
    getSchema(): GeneratorSchema;
    private constructRules;
    getType(): GeneratorType;
    getTypedSettings(): ContinentGeneratorSettings;
    getRules(): Readonly<Record<ContinentRuleCategories, Record<string, Rule>>>;
    getLandmassRegions(): readonly LandmassRegion[];
    simulate(): void;
    private clearTempCellData;
    private growPlates;
    private growLandmasses;
    private growIslands;
    private growCoastalIslands;
    private forcePoles;
    private markLandAndOcean;
    private removeLakes;
    private addCoasts;
    private addMountains;
    calculateElevation(): void;
    private buildLandmassRegions;
    getLandmasses(): LandmassRegion[];
    getPlateGenerator(): PlateGenerator;
    getPlates(): PlateRegion[];
    private getUsableArea;
}
export {};
