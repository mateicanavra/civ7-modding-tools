/**
 * @file extension-slot.tsx
 * @copyright 2026, Firaxis Games
 * @description SolidJS extension slot component. Provides a slot for injecting extension components registered under a given name.
 */
import { ExtensibleComponentBase } from "/core/ui-next/services/component-registry.js";
export type ExtensionProps = Record<string, unknown> & {
    extends: ExtensibleComponentBase;
    name: string;
};
/**
 * A slot for injecting extension components registered under the given name.
 * The extension components will receive all props passed to the slot.
 */
export declare const ExtensionSlot: any;
