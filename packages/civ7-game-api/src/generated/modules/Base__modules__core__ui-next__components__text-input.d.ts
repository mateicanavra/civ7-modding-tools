/**
 * @file fxs-textbox.ts
 * @copyright 2022 - 2026, Firaxis Games
 * @description A textbox primitive.
 */
import { Accessor, Setter } from "solid-js";
import { PropsRef } from "/core/ui-next/utilities/solid-utilities.js";
export interface TextInputProps {
    value: Accessor<string>;
    setValue: Setter<string>;
    placeholder?: string;
    enableVirtualKeyboard?: boolean;
    ref?: PropsRef<HTMLInputElement>;
    class?: string;
    inputClass?: string;
    disabled?: boolean;
    disableFocus?: boolean;
    autoFocus?: boolean;
    /** Applies the focused border without changing focus or editing state. */
    highlighted?: boolean;
    setIsEditing?: Setter<boolean>;
    hotkeyAction?: string;
    tabIndex?: number;
    /** When enabled, setValue only updates when the user hits the enter key */
    enterMode?: boolean;
    onKeyDown?: (event: KeyboardEvent) => void;
}
export declare const TextInput: any;
