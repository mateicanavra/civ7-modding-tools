import { Accessor, Setter } from "solid-js";
import { Mutator } from "/core/ui-next/utilities/solid-utilities.js";
export declare function useWindowSize(): any;
export declare function useIsSmallScreen(): any;
export declare function useAspectRatio(): any;
export declare function createLayoutModel(): {
    screenWidth: any;
    screenHeight: any;
    screenWidthScaled: any;
    screenHeightScaled: any;
    screenWidthDownScaled: any;
    screenHeightDownScaled: any;
    toScaledPixels: (px: number) => any;
};
export declare const LayoutModel: any;
export declare function calcAuto<T>(element: HTMLElement, setter: Accessor<Setter<T>>, getValue: (e: HTMLElement, prev: T) => T): void;
export declare function calcAutoHeight(element: HTMLElement, setter: Accessor<Setter<number>>): void;
export declare function calcAutoWidth(element: HTMLElement, setter: Accessor<Setter<number>>): void;
export interface CalcAutoGroupDimension {
    element: Element;
    size: number;
}
export declare function calcAutoGroupHeight(element: HTMLElement, setter: Accessor<Setter<CalcAutoGroupDimension>>): void;
export declare function calcAutoGroupWidth(element: HTMLElement, setter: Accessor<Setter<CalcAutoGroupDimension>>): void;
export type MapSignal<T, U> = [
    Accessor<Map<T, U>>,
    mutator: Mutator<Map<T, U>>
];
export declare function createMapSignal<T, U>(defaultValue?: Map<T, U>): MapSignal<T, U>;
export declare function createCalcAutoGroupSignal(calc: (map: Map<Element, number>) => number): [
    Accessor<number>,
    (value: CalcAutoGroupDimension) => void
];
export declare function createCalcAutoMinGroupSignal(): [
    Accessor<number>,
    (value: CalcAutoGroupDimension) => void
];
