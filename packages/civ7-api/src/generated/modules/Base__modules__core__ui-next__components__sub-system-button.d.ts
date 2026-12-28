import { Accessor } from "solid-js";
import { type ActivatableProps } from "/core/ui-next/components/activatable.js";
export interface SubSystemButtonProps extends ActivatableProps {
    tooltip: string;
    bgImg: string;
    tutorialHighlight?: string;
    turnCounterValue?: Accessor<number | undefined>;
    turnCounterTooltip?: string;
    manualHighlight?: boolean;
}
export declare const SubSystemButton: any;
