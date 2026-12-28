import { type Component, type JSX } from "solid-js";
import { type FiligreeTitleBaseProps } from "/core/ui-next/components/filigree-title.js";
export declare interface SidebarChooserProps extends JSX.HTMLAttributes<HTMLDivElement> {
    context: string;
    id: string;
    name: string;
    title: string;
    closeButtonAudioGroup: string | undefined;
    class?: string;
    /** Overrides the default FiligreeTitle variant used for the header, e.g. `FiligreeTitle.Divider`. */
    titleVariant?: Component<FiligreeTitleBaseProps>;
    /** Set to true when the chooser should close. */
    closing: boolean;
    /** Additional content rendered outside of the main panel area */
    sideContent?: JSX.Element;
    /** Called when the close button is activated. */
    onClose?: () => void;
}
export declare const SidebarChooser: any;
