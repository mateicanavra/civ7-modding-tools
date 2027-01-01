import type { ShippedUiCall } from "@civ7/game-api/catalog";
import type { ContextManager } from "/core/ui/context-manager/context-manager.js";

// Constrain the two reviewed names to calls in the shipped main menu. The shell
// still checks availability at execution and treats native results as unknown.
type MainMenuCall = ShippedUiCall<"/core/ui/shell/main-menu/main-menu.js">;
type DesktopExit = Extract<
  MainMenuCall,
  {
    receiver: "engine";
    member: "call";
    selector: "exitToDesktop";
    argumentCount: 1;
    operandCount: 0;
  }
>["selector"];
type DesktopCapability = Extract<
  MainMenuCall,
  { receiver: "UI"; member: "canExitToDesktop"; argumentCount: 0 }
>["member"];

type MapRow = { File: unknown; Domain?: unknown; WorldBuilderOnly?: unknown };
type Empty = Readonly<Record<PropertyKey, never>>;
/** Unqualified game globals stay unknown until a native read verifies them. */
type NativeValue = { value: unknown; invalidReason?: unknown };
type SetupParameter = {
  invalidReason: unknown;
  readOnly: unknown;
  value?: NativeValue;
  values?: readonly NativeValue[];
  domain?: { possibleValues?: readonly NativeValue[] };
};
type LoadResult = (result: { result: unknown }) => void;
type Modding = {
  getInstalledMods(): readonly {
    id: unknown;
    enabled: unknown;
    handle?: unknown;
    allowance?: unknown;
  }[];
  getActiveMods(): readonly unknown[];
  getModInfo(handle: unknown): { id: unknown };
  getModulesToExclude?(): readonly string[];
  getModHandle?(id: string): unknown;
};
export type SaveResult = (id: number, files: readonly Record<string, unknown>[]) => void;
export type Document = {
  readonly foreground?: () =>
    | {
        root: object;
        foregroundMainMenu: boolean;
        interactiveMainMenu?: boolean;
      }
    | undefined;
  readonly shellUI?: () =>
    | {
        isInShell(): unknown;
        isInGame(): unknown;
        isInLoading(): unknown;
      }
    | undefined;
  readonly desktopExit?: () => {
    attempt: { requestId?: string };
    engine?: { isAttached: unknown; call(name: DesktopExit): unknown };
    ui?: {
      isInShell(): unknown;
      isInGame(): unknown;
      isInLoading(): unknown;
    } & Record<DesktopCapability, () => unknown>;
    menu?: object;
    timer?: (callback: () => void, ms: number) => number;
    cancel?: (handle: number) => void;
  };
  readonly start?: () => {
    attempts: Map<string, "saved" | "rules" | "settings" | "human" | "options" | "closed">;
    pending: {
      revision?: number;
      saved?: {
        requestId: string;
        identity: string;
        entry: Record<string, unknown>;
        revision?: number;
      };
    };
    saves?: () => {
      mods?: () => { modding?: Modding; full: unknown };
      storage?: {
        querySaveGameList(options: Record<string, unknown>): number;
        closeFileListQuery(id: number): void;
      };
      engine?: {
        on(event: string, fn: SaveResult | LoadResult): void;
        off(event: string, fn: SaveResult | LoadResult): void;
      };
      ok?: number;
      waiting?: number;
      local?: number;
      normal?: number;
      single?: number;
      config?: number;
      timer?: (callback: () => void, ms: number) => number;
      cancel?: (handle: number) => void;
    };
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
      findGameParameter(name: string): SetupParameter | undefined;
      findPlayerParameter?(id: number, name: string): SetupParameter | undefined;
      setGameParameterValue(key: string, value: unknown): void;
      setPlayerParameterValue?(id: number, key: string, value: unknown): void;
    };
    Database?: {
      makeHash(size: string): unknown;
      query(name: "config", sql: string, size: string): unknown;
    };
    SlotStatus?: { SS_TAKEN: unknown; SS_COMPUTER: unknown };
    ServerType?: { SERVER_TYPE_NONE: unknown };
    Network?: {
      hostGame(server: number): unknown;
      loadGame?(params: Record<string, unknown>, server: number): unknown;
    };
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
    Modding?: Modding;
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
  readonly returnToMenu?: () => {
    engine: unknown;
    online: unknown;
    automation: unknown;
    benchmark: unknown;
    attempt: {
      requestId?: string;
      retired?: boolean;
      session?: { game: unknown; ui: unknown; engine: unknown; configuration: unknown };
    };
    timer?: (callback: () => void, ms: number) => number;
    cancel?: (handle: number) => void;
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
  readonly manager?: Pick<typeof ContextManager, "isGameActive"> &
    Partial<Pick<typeof ContextManager, "getCurrentTarget">>;
};

export type Context = {
  readonly deps: { readonly instance: () => Document | undefined };
  readonly scope: Empty;
  readonly config: Empty;
  readonly invocation: Empty;
  readonly provided: Empty;
};
