import { Accessor, type JSX } from "solid-js";
import { ActivatableProps } from "/core/ui-next/components/activatable.js";
export interface SelectorSmallProps<T> extends ActivatableProps {
    audioSegment?: string;
    items: {
        /** Text key for the item's name **/
        name: string;
        /** Arguments for the localized name text key **/
        nameArgs?: LocalizedTextArgument[];
        description?: string;
        value: T;
    }[];
    selectedValue: Accessor<T>;
    setSelectedValue: (value: T) => void;
    style?: JSX.CSSProperties;
    disabled?: boolean;
    fixedWidth?: string;
    previousActionKey?: string;
    nextActionKey?: string;
    arrowClass?: string;
    alwaysShowHotkeys?: boolean;
}
export declare const SelectorSmall: any;
