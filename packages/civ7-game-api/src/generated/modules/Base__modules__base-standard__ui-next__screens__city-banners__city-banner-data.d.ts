/**
 * @file city-banner-data.ts
 * @copyright 2026, Firaxis Games
 */
import { Accessor } from "solid-js";
import { ComponentID } from "/core/ui/utilities/utilities-component-id.js";
import { ProductionPanelCategory } from "/base-standard/ui/production-chooser/production-chooser-helpers.js";
export declare enum BannerType {
    Town = "town",
    City = "city",
    Village = "village",
    CityState = "citystate"
}
export type RelationshipClass = "friendly" | "hostile" | "neutral" | undefined;
export interface CityBannerIdentity {
    cityID: ComponentID;
    location: PlotCoord;
    bannerType: BannerType;
    isLocalPlayerCity: boolean;
    name: string;
    /** Raw (unstylized) leader/suzerain name key or display name shown in `CityBannerNameTooltip`. */
    leaderName: string;
    /** Raw (unstylized) civilization name key shown in `CityBannerNameTooltip`. */
    civName: string;
    /** Raw (unstylized) city-state bonus name key, or "" if not applicable. */
    cityStateBonusName: string;
    portraitIcon: string;
    cityStateColor: string;
    suzerainPlayerId: PlayerId;
    /** Gameplay city-state bonus type used to resolve the bonus icon, or "" if not applicable. */
    cityStateBonusType: string;
    /** Raw city-state type name key shown on the city-state icon tooltip. */
    cityStateTypeName: string;
}
export interface CityBannerCapitalInfo {
    isCapital: boolean;
    isOriginalCapital: boolean;
    isOriginalCapitalCurrent: boolean;
}
export interface CityBannerReligionInfo {
    isHolyCity: boolean;
    hasReligion: boolean;
    urbanReligionType: string | undefined;
    urbanReligionTooltip: string | undefined;
    urbanReligionTooltipArgs: LocalizedTextArgument[];
    showRuralReligion: boolean;
    ruralReligionType: string | undefined;
    ruralReligionTooltip: string | undefined;
    ruralReligionTooltipArgs: LocalizedTextArgument[];
}
export interface CityBannerWarInfo {
    isAtWar: boolean;
    isInProxyWar: boolean;
    controllingPlayerId: PlayerId;
}
export interface CityBannerStatusInfo {
    visible: boolean;
    disabled: Accessor<boolean>;
    statusIcon: string;
    statusTooltip: string;
    tradeNetworkHidden: boolean;
    tradeNetworkTooltip: string;
    hasUnrest: boolean;
    unrestTurns: number;
    isBeingRazed: boolean;
    razedTurns: number;
    population: number;
    currentFood: number;
    growthThreshold: number;
    turnsUntilGrowth: number;
    foodPerTurn: number;
    canGrow: boolean;
    growthType: GrowthTypes | null;
    projectType: string | null;
    showProductionQueue: boolean;
    prodPerTurn: number;
    turnsLeft: number;
    percent: number;
    currentProduction: ProductionQueueItem | undefined;
    buildQueue: ProductionQueueItem[];
}
export interface CityBannerData {
    identity: CityBannerIdentity;
    capital: CityBannerCapitalInfo;
    religion: CityBannerReligionInfo;
    war: CityBannerWarInfo;
    conquered: boolean;
    relationship: RelationshipClass;
    status: CityBannerStatusInfo;
}
export interface ProductionQueueItem {
    type: string;
    name: string;
    icon: string;
    kind: ProductionPanelCategory;
    cost: number;
    progress: number;
    turns: number;
}
export declare const areCityBannersDisabled: any, setCityBannersDisabled: any;
/** Reactive data and lifecycle operations for all city banners. */
export interface CityBannersModel {
    cityIds: Accessor<ComponentID[]>;
    getBannerData: (cityID: ComponentID) => CityBannerData | undefined;
}
/** Creates the reactive model used by the city banners screen. */
export declare function createCityBannersModel(): CityBannersModel;
export declare const CityBannersModel: any;
