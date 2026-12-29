import "@civ7/game-api/app-ui/shell";

type ShellTag = HTMLElementTagNameMap["fxs-button"];
// @ts-expect-error The shell realm must not activate a game-only element.
type GameOnlyTag = HTMLElementTagNameMap["screen-benchmark"];

declare const shellTag: ShellTag;
void shellTag;

export {};
