/**
 * @file typehead-search-bar.tsx
 * @copyright 2026, Firaxis Games
 * @description Search bar component for map search functionality.
 */
import { SearchBarProps } from "/core/ui-next/components/search-bar.js";
export declare const PROTECTED_IMPORTS: any[];
export interface TypeHeadSearchBarProps extends SearchBarProps {
    onAccept?: () => void;
    onCancel?: () => void;
    searchTerms?: string[];
    appendMode?: boolean;
}
export declare const TypeHeadSearchBar: any;
