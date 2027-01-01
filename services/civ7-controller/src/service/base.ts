import type { ContextManager } from "/core/ui/context-manager/context-manager.js";

type MapRow = { File: unknown; Domain?: unknown; WorldBuilderOnly?: unknown };
type Empty = Readonly<Record<PropertyKey, never>>;
/** Unqualified game globals stay unknown until a native read verifies them. */
export type Document = {
  readonly start?: () => {
    attempts: Map<string, "settings" | "human" | "closed">;
    pending: { revision?: number };
    Configuration?: {
      getGame(): {
        gameSeed: unknown;
        participatingPlayerIDs: unknown;
        aiPlayerIDs: unknown;
        humanPlayerIDs: unknown;
        hiddenPlayerCount: unknown;
      };
      getMap(): { script: unknown; mapSize: unknown; mapSeed: unknown; maxMajorPlayers: unknown };
      getPlayer(id: number): { slotStatus: unknown };
      editPlayer(id: number): { setSlotStatus(status: number): void };
      editMap(): {
        setScript(script: string): void;
        setMapSize(size: string): void;
        setMapSeed(seed: number): void;
        setMaxMajorPlayers(count: number): void;
      };
      editGame(): {
        setGameSeed(seed: number): void;
        setParticipatingPlayerCount(count: number): void;
      };
    };
    GameSetup?: {
      currentRevision: unknown;
      findGameParameter(name: string):
        | {
            invalidReason: unknown;
            readOnly: unknown;
            value: { invalidReason: unknown; value: unknown };
            domain?: { possibleValues?: readonly { value: unknown; invalidReason?: unknown }[] };
          }
        | undefined;
      setGameParameterValue(key: string, value: string | number): void;
    };
    Database?: {
      makeHash(size: string): unknown;
      query(name: "config", sql: string, size: string): unknown;
    };
    SlotStatus?: { SS_TAKEN: unknown; SS_COMPUTER: unknown };
    ServerType?: { SERVER_TYPE_NONE: unknown };
    Network?: { hostGame(server: number): unknown };
  };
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
  readonly configuration?: () => unknown;
  readonly loadingStates?: () => unknown;
  readonly begin?: () => {
    loaded: unknown;
    automation: unknown;
    benchmark: unknown;
    attempt: { requestId?: string };
  };
  readonly restart?: () => { network: unknown; attempts: Set<string> };
  readonly revealedStates?: () => unknown;
  readonly map?: () => {
    gameplayMap: unknown;
    players: unknown;
    playerIds: unknown;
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
