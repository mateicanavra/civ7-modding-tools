import { Accessor } from "solid-js";
import { TriggerHost, TriggerType } from "/core/ui-next/components/trigger.js";
export declare const HIDE_TOOLTIPS_HOLD_THRESHOLD_MS = 1000;
export interface TooltipModel extends TriggerHost {
    readonly active: Accessor<number[]>;
    readonly targets: Accessor<Record<number, WeakRef<HTMLElement> | PlotCoord>>;
    readonly locked: Accessor<number | undefined>;
    readonly isAutolockAvailable: Accessor<boolean>;
    readonly childTooltipTable: ReadonlyMap<number, Accessor<number[]>>;
    readonly register: (name: number, childListAccessor: Accessor<number[]>) => () => void;
    readonly isActive: (name: number | undefined) => boolean;
    /**
     * tracks if the user has explicitly hidden tooltips via the inspect action
     * This is not the same as the tooltip systems being disabled in certain screens
     */
    readonly tooltipsHidden: () => boolean;
    /** Toggle the tooltipsHidden state. Used by the hold-to-hide inspect action. */
    readonly toggleTooltipsHidden: () => void;
    readonly isLocked: (name: number | undefined) => boolean;
    readonly unlock: () => void;
    readonly pop: () => void;
    readonly getTarget: (name: number) => HTMLElement | PlotCoord | undefined;
    readonly unlockAll: () => void;
    readonly isAutoLocking: (name: number | undefined) => boolean;
    /** Attempt to lock or toggle the lock state of the current active tooltip. */
    readonly lock: () => boolean;
    readonly triggerTooltip: (name: number, type: TriggerType, source: HTMLElement | PlotCoord | undefined) => void;
}
export declare const TooltipModel: any;
