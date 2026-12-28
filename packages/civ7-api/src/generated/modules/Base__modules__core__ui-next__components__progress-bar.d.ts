import { Component } from "solid-js";
import { JSX } from "solid-js/jsx-runtime";
export interface ProgressBarProps extends JSX.HTMLAttributes<HTMLElement> {
    titleText?: string;
    progressString?: string;
    progressPercent: number;
    secondaryProgressPercent?: number;
    progressBGColor?: string;
    barBGColor?: string;
}
export declare const ProgressBar: Component<ProgressBarProps>;
