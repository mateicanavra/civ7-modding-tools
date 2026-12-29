/**
 * @file build-queue-panel.tsx
 * @copyright 2026, Firaxis Games
 * @description Displays the build queue for the selected city
 */
import { JSX } from "solid-js";
import { BuildQueueItem } from "/base-standard/ui-next/screens/production-chooser/build-queue-model.js";
export interface BuildQueuePanelItemProps {
    item: BuildQueueItem;
    index: number;
    class?: string;
    onMoveUp?: () => void;
    onDelete?: () => void;
    header?: JSX.Element;
}
export declare const BuildQueuePanelItem: any;
export declare const BuildQueuePanel: any;
