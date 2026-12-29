import type { ContextManager } from "/core/ui/context-manager/context-manager.js";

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
  readonly visibility?: () => {
    gameplayMap: unknown;
    players: unknown;
    playerIds: unknown;
    revealedStates: unknown;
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
