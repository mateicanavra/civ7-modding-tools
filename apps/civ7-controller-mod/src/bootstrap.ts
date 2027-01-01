import { withCompletion } from "./completion.js";
import { createRealmEntry, type ReadDocument } from "./entry.js";

// Component support declares Loading as a global lexical class in the UI document.
declare const Loading: { readonly isLoaded?: unknown } | undefined;
type DocumentState = NonNullable<ReturnType<ReadDocument>>;
const installed = Symbol.for("civ7.controller.document.v1");
type Entry = ReturnType<typeof createRealmEntry> & {
  [installed]?: { document: Document; realm: DocumentState["realm"] };
};
type Saves = ReturnType<NonNullable<ReturnType<NonNullable<DocumentState["start"]>>["saves"]>>;
type DesktopExit = ReturnType<NonNullable<DocumentState["desktopExit"]>>;
type RealmGlobal = typeof globalThis &
  Omit<ReturnType<NonNullable<DocumentState["start"]>>, "attempts" | "pending"> &
  ReturnType<NonNullable<DocumentState["selection"]>> &
  ReturnType<NonNullable<DocumentState["modules"]>> & {
    SerializerResult?: { RESULT_OK: number; RESULT_PENDING: number };
    ModAllowance?: { Full: unknown };
    GameStateStorage?: Saves["storage"];
    engine?: Saves["engine"] & DesktopExit["engine"];
    UI?: DesktopExit["ui"];
    SaveLocations?: { LOCAL_STORAGE: number };
    SaveLocationCategories?: { NORMAL: number };
    SaveTypes?: { SINGLE_PLAYER: number };
    SaveFileTypes?: { GAME_CONFIGURATION: number };
    Civ7ControllerV1?: Entry;
    Game?: unknown;
    Units?: unknown;
    Cities?: unknown;
    GameInfo?: unknown;
    EndTurnBlockingTypes?: unknown;
    IgnoreNotificationType?: unknown;
    GameContext?: unknown;
    Autoplay?: unknown;
    Automation?: unknown;
    Online?: unknown;
    Benchmark?: unknown;
    GameplayMap?: unknown;
    Players?: unknown;
    PlayerIds?: unknown;
    UIGameLoadingState?: unknown;
    RevealedStates?: unknown;
  };

// main-menu.js canPerformInputs() can skip the intro. Read the foreground state without invoking it.
function foreground(
  manager: DocumentState["manager"]
): ReturnType<NonNullable<DocumentState["foreground"]>> {
  const root = manager?.getCurrentTarget?.();
  if (!root?.tagName) return;
  if (root.tagName !== "MAIN-MENU") return { root, foregroundMainMenu: false };
  const main = { root, foregroundMainMenu: true };
  try {
    return { ...main, interactiveMainMenu: interactiveMenu(root) };
  } catch {
    return main;
  }
}

function interactiveMenu(root: HTMLElement) {
  const menu = (
    root as HTMLElement & {
      maybeComponent?: { mainMenuActivated?: unknown; inSubScreen?: unknown };
    }
  ).maybeComponent;
  const slot = root.querySelector("#MainMenuSlot");
  const movie = root.querySelector(".movie-container");
  if (
    !slot ||
    !movie ||
    typeof menu?.mainMenuActivated !== "boolean" ||
    typeof menu.inSubScreen !== "boolean"
  )
    return;
  return (
    menu.mainMenuActivated &&
    !menu.inSubScreen &&
    root.getAttribute("disabled") !== "true" &&
    !root.classList.contains("hidden") &&
    !root.classList.contains("create") &&
    slot.classList.contains("hidden") === false &&
    movie.children.length === 0
  );
}

export function install(realm: DocumentState["realm"], manager?: DocumentState["manager"]) {
  const host: RealmGlobal = globalThis;
  const document = host.document;
  if (!document) throw new Error("Controller requires an App UI document");
  const existing = host.Civ7ControllerV1;
  if (existing !== undefined) {
    const origin = existing[installed];
    if (!origin) throw new Error("Controller global already in use");
    if (origin.document === document && origin.realm === realm) return;
  }
  const boot = [realm, Date.now().toString(36), Math.random().toString(36).slice(2)].join("-");
  const attempts: ReturnType<NonNullable<DocumentState["start"]>>["attempts"] = new Map();
  const pending = {};
  const beginAttempt = {};
  const menuAttempt = {};
  const exitAttempt = {};
  const restarts = new Set<string>();
  const current = (): boolean => host.document === document && host.Civ7ControllerV1 === enter;
  const enter: Entry = createRealmEntry(() => {
    if (!current()) return;
    if (realm === "shell") {
      return {
        realm,
        boot,
        foreground: () => foreground(manager),
        shellUI: () => host.UI,
        desktopExit: () => {
          const screen = foreground(manager);
          return {
            attempt: exitAttempt,
            engine: host.engine,
            ui: host.UI,
            menu: screen?.interactiveMainMenu ? screen.root : undefined,
            timer:
              typeof setTimeout === "function" ? (fn, ms) => Number(setTimeout(fn, ms)) : undefined,
            cancel: typeof clearTimeout === "function" ? (id) => clearTimeout(id) : undefined,
          };
        },
        start: () => ({
          attempts,
          pending,
          saves: () => ({
            mods: () => ({ modding: host.Modding, full: host.ModAllowance?.Full }),
            storage: host.GameStateStorage,
            engine: host.engine,
            local: host.SaveLocations?.LOCAL_STORAGE,
            normal: host.SaveLocationCategories?.NORMAL,
            single: host.SaveTypes?.SINGLE_PLAYER,
            config: host.SaveFileTypes?.GAME_CONFIGURATION,
            ok: host.SerializerResult?.RESULT_OK,
            waiting: host.SerializerResult?.RESULT_PENDING,
            timer:
              typeof setTimeout === "function" ? (fn, ms) => Number(setTimeout(fn, ms)) : undefined,
            cancel: typeof clearTimeout === "function" ? (id) => clearTimeout(id) : undefined,
          }),
          Configuration: host.Configuration,
          GameSetup: host.GameSetup,
          Database: host.Database,
          SlotStatus: host.SlotStatus,
          ServerType: host.ServerType,
          Network: host.Network,
        }),
        modules: () => ({
          UI: host.UI,
          GameModeTypes: host.GameModeTypes,
          Configuration: host.Configuration,
          Modding: host.Modding,
          GameSetup: host.GameSetup,
        }),
        selection: () => ({
          UI: host.UI,
          Configuration: host.Configuration,
          GameSetup: host.GameSetup,
          get GameSetupDomainValueInvalidReason() {
            return host.GameSetupDomainValueInvalidReason;
          },
          Database: host.Database,
        }),
      };
    }
    return {
      realm,
      boot,
      manager,
      game: host.Game,
      ui: host.UI,
      units: host.Units,
      cities: host.Cities,
      gameInfo: host.GameInfo,
      blockingTypes: host.EndTurnBlockingTypes,
      ignoreNotificationType: host.IgnoreNotificationType,
      gameContext: host.GameContext,
      autoplay: host.Autoplay,
      // Optional map bindings may throw on access in an unrelated game document.
      configuration: () => host.Configuration,
      loadingStates: () => host.UIGameLoadingState,
      begin: () => ({
        loaded: typeof Loading === "undefined" ? undefined : Loading?.isLoaded,
        automation: host.Automation,
        benchmark: host.Benchmark,
        attempt: beginAttempt,
      }),
      returnToMenu: () => ({
        engine: host.engine,
        online: host.Online,
        automation: host.Automation,
        benchmark: host.Benchmark,
        attempt: menuAttempt,
        timer:
          typeof setTimeout === "function" ? (fn, ms) => Number(setTimeout(fn, ms)) : undefined,
        cancel: typeof clearTimeout === "function" ? (id) => clearTimeout(id) : undefined,
      }),
      restart: () => ({ network: host.Network, attempts: restarts }),
      revealedStates: () => host.RevealedStates,
      map: () => ({
        get gameplayMap() {
          return host.GameplayMap;
        },
        players: host.Players,
        playerIds: host.PlayerIds,
      }),
      actionPanel: () => {
        const panel = document.querySelector<Element & { maybeComponent?: unknown }>(
          ".action-panel"
        );
        return {
          component: panel?.maybeComponent,
          disabled: panel
            ?.querySelector(".action-panel__button-next-action")
            ?.classList.contains("disabled"),
        };
      },
    };
  });
  withCompletion(enter, realm, boot, current);
  Object.defineProperty(enter, installed, { value: { document, realm } });
  Object.defineProperty(host, "Civ7ControllerV1", { value: enter, configurable: true });
}
