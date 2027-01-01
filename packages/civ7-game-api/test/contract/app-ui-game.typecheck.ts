import "@civ7/game-api/app-ui/game";

type GameTag = HTMLElementTagNameMap["screen-benchmark"];

declare const gameTag: GameTag;
void gameTag;

// component-support.js supplies a lexical class shared with the shell.
const initialized: boolean = Loading.isInitialized;
const loaded: boolean = Loading.isLoaded;
const finished: boolean = Loading.isFinished;
Loading.runWhenLoaded(() => {});
Loading.runWhenFinished(() => {});
void [initialized, loaded, finished];

// @ts-expect-error Official call sites do not declare the native loading enum.
type LoadingCodes = typeof UIGameLoadingState;
// @ts-expect-error Reading a state does not establish a typed Begin action.
type Begin = typeof UI.notifyUIReady;
// @ts-expect-error The pause menu reads injected configuration.
type MapConfiguration = typeof Configuration.getMap;
// @ts-expect-error The Restart call is supplied by the host.
type Restart = typeof Network.restartGame;

export {};
