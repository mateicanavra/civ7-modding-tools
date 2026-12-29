/**
 * @file map-search-sidebar.tsx
 * @copyright 2026 Firaxis Games
 * @description Sidebar drawer and helper tabs for Map Search
 */
import { Component } from "solid-js";
export declare const PROTECTED_IMPORTS: any[];
export interface MapSearchSidebarProps {
    ref?: HTMLDivElement | ((el: HTMLDivElement) => void);
    tabTitle: string;
    setTabTitle: (title: string) => void;
    searchTextFilter: string;
    searchHistory: string[];
    onAddSearchTerm: (term: string) => void;
    onRemoveSearchTerm: (term: string) => void;
    onApplyHistoryTerm: (term: string) => void;
    /** X: removes the last term from the targeted (search or filter) field. */
    onUndo: () => void;
    /** LT: switches the targeted field between search and filter. */
    onToggleTarget: () => void;
    /** RT: executes the search without closing the helper. */
    onSearch: () => void;
}
export declare const MapSearchSidebar: Component<MapSearchSidebarProps>;
