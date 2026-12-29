import { JSX, Setter } from "solid-js";
export interface RingMeterProps extends JSX.HTMLAttributes<HTMLDivElement> {
    min?: number;
    max: number;
    value: number;
    animationDuration?: number;
    setValue?: Setter<number>;
    audio?: {
        /** Audio group override */
        group?: string;
        onFillSound?: string;
        onRingAnimateStop?: string;
    };
    contentClass?: string;
    isTopOrigin?: boolean;
    ringImage?: string;
    ringTint?: string;
    progressPips?: number[];
}
/** A value segment rendered within a {@link MultiRingMeter}. */
export type MultiRingMeterPart = Pick<RingMeterProps, "value" | "ringImage" | "ringTint"> & {
    showSeparator?: boolean;
};
/** Props for a single ring divided into cumulative value segments. */
export interface MultiRingMeterProps extends JSX.HTMLAttributes<HTMLDivElement> {
    max: number;
    parts: readonly MultiRingMeterPart[];
    animationDuration?: number;
    isTopOrigin?: boolean;
    ringImage?: string;
    ringClass?: string;
    contentClass?: string;
    separatorClass?: string;
}
export declare const RingMeter: any;
/** Renders one ring divided into independently configured cumulative value segments. */
export declare const MultiRingMeter: any;
