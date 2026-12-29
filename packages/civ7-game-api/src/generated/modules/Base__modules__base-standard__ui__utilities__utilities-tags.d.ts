/**
 * @file utilities-tags.ts
 * @copyright 2025, Firaxis Games
 * @description Utilities to interact with the Tags defined in Gameplay DBs
 */
export declare function composeTagString(tags: string[]): string;
export declare function getTagsFromType(type: string): string[];
/** Checks if a Type has a specific tag type */
export declare function getTypeHasTag(type: string, TypeTag: string): boolean;
export declare const getConstructibleTagsFromType: typeof getTagsFromType;
export declare const ConstructibleHasTagType: typeof getTypeHasTag;
