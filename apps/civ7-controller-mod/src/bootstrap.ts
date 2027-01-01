import { withCompletion } from "./completion.js";
import { createRealmEntry, type ReadDocument } from "./entry.js";

// Component support declares Loading as a global lexical class in the UI document.
declare const Loading: { readonly isLoaded?: unknown } | undefined;
type DocumentState = NonNullable<ReturnType<ReadDocument>>;
const installed = Symbol.for("civ7.controller.document.v1");
type Entry = ReturnType<typeof createRealmEntry> & {
  [installed]?: { document: Document; realm: DocumentState["realm"] };
};
type RealmGlobal = typeof globalThis &
  Omit<ReturnType<NonNullable<DocumentState["start"]>>, "attempts" | "pending"> &
  ReturnType<NonNullable<DocumentState["selection"]>> &
  ReturnType<NonNullable<DocumentState["modules"]>> & {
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
    Benchmark?: unknown;
    GameplayMap?: unknown;
    Players?: unknown;
    PlayerIds?: unknown;
    UIGameLoadingState?: unknown;
    RevealedStates?: unknown;
  };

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
  const restarts = new Set<string>();
  const current = (): boolean => host.document === document && host.Civ7ControllerV1 === enter;
  const enter: Entry = createRealmEntry(() => {
    if (!current()) return;
    if (realm === "shell") {
      return {
        realm,
        boot,
        start: () => ({
          attempts,
          pending,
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
