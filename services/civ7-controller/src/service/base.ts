import type { ContextManager } from "/core/ui/context-manager/context-manager.js";

type MapRow = { File: unknown; Domain?: unknown; WorldBuilderOnly?: unknown };
type Empty = Readonly<Record<PropertyKey, never>>;
/** Unqualified game globals stay unknown until a native read verifies them. */
export type Document = {
  readonly game?: unknown;
  readonly ui?: unknown;
  readonly units?: unknown;
  readonly cities?: unknown;
  readonly gameInfo?: unknown;
  readonly blockingTypes?: unknown;
  readonly ignoreNotificationType?: unknown;
  readonly gameContext?: unknown;
  readonly autoplay?: unknown;
  readonly modules?: () => {
    UI?: { isInShell(): unknown; isInGame(): unknown; isInLoading(): unknown };
    GameModeTypes?: { SINGLEPLAYER: unknown };
    Configuration?: {
      getGame(): {
        gameMode: unknown;
        isAnyMultiplayer: unknown;
        isSavedGame: unknown;
        enabledModCount: unknown;
        getEnabledModId(index: number): unknown;
      };
    };
    Modding?: {
      getInstalledMods(): readonly { id: unknown; enabled: unknown }[];
      getActiveMods(): readonly unknown[];
      getModInfo(handle: unknown): { id: unknown };
    };
    GameSetup?: { currentRevision: unknown };
  };
  readonly visibility?: () => {
    gameplayMap: unknown;
    players: unknown;
    playerIds: unknown;
    revealedStates: unknown;
  };
  readonly selection?: () => {
    UI?: { isInShell(): unknown; isInGame(): unknown; isInLoading(): unknown };
    Configuration?: { getMap(): { script: unknown } };
    GameSetupDomainValueInvalidReason?: { Valid: unknown };
    GameSetup?: {
      currentRevision: unknown;
      findGameParameter(name: "Map"):
        | {
            invalidReason: unknown;
            value?: { value: unknown; invalidReason: unknown };
            domain?: { possibleValues?: readonly { value: unknown; invalidReason?: unknown }[] };
          }
        | undefined;
    };
    Database?: {
      changes(name: "config"): unknown;
      query(name: "config", sql: string): Iterable<MapRow> | ArrayLike<MapRow>;
    };
  };
  readonly actionPanel?: () => { component: unknown; disabled: unknown };
  readonly realm: "shell" | "game";
  readonly boot: string;
  readonly manager?: Pick<typeof ContextManager, "isGameActive">;
};

export type Context = {
  readonly deps: { readonly instance: () => Document | undefined };
  readonly scope: Empty;
  readonly config: Empty;
  readonly invocation: Empty;
  readonly provided: Empty;
};
