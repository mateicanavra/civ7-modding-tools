import "@civ7/game-api/app-ui/shell";

type ShellTag = HTMLElementTagNameMap["fxs-button"];
// @ts-expect-error The shell realm must not activate a game-only element.
type GameOnlyTag = HTMLElementTagNameMap["screen-benchmark"];

declare const shellTag: ShellTag;
void shellTag;

// A shell can also finish loading. These signals alone cannot identify a game.
const loaded: boolean = Loading.isLoaded;
const finished: boolean = Loading.isFinished;
Loading.runWhenLoaded(() => {});
void [loaded, finished];

// @ts-expect-error The picker uses a host binding outside the generated API.
type MapSelection = typeof GameSetup.setGameParameterValue;
// @ts-expect-error The shell declaration entry does not expose native Host.
type Host = typeof Network.hostGame;

export {};
