import { ProductionPanelCategory } from "/base-standard/ui/production-chooser/production-chooser-helpers.js";
export interface BuildQueueItem {
    category: ProductionPanelCategory;
    type: string;
    description: string;
    name: string;
    icon: string;
    percentComplete: number;
    turnsRemaining: number;
}
export interface BuildQueueModel {
    lastCompletedItem?: BuildQueueItem;
    buildQueue: BuildQueueItem[];
    cancelItem: (index: number) => boolean;
    moveItemUp: (index: number) => boolean;
}
export declare const BuildQueueModel: any;
