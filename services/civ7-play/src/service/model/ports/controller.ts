import type {
  AutoplayDispatch,
  AutoplayEvidence,
  AutoplayOptions,
  BeginEvidence,
  LifecycleDispatch,
  MapGridEvidence,
  MapSummaryEvidence,
  MapSummaryQuery,
  NotificationsEvidence,
  RestartEvidence,
  ReturnToMenuEvidence,
  TurnDispatch,
  TurnEvidence,
  UnitPathEvidence,
  UnitPathQuery,
  VisibilityEvidence,
  VisibilityQuery,
} from "@civ7/controller-wire";
import type { Effect } from "effect";
import type { City, CityInput, NotificationsInput, Target, Unit, UnitInput } from "../dto/index.js";

export type Observation = Readonly<{ requestId: string; target: Target }>;
export type Receipt<A> =
  | Readonly<{ status: "matched"; requestId: string; target: Target; value: A }>
  | Readonly<{ status: "unavailable" | "refused" | "indeterminate" }>;

type Refusal =
  { kind: "replaced" } | { kind: "refused"; reason: "blocked" | "changed" | "unavailable" };
export type DispatchReceipt = Receipt<Refusal | LifecycleDispatch>;
type Read<A> = Refusal | { kind: "observed"; evidence: A };
type AutoplayWrite = Refusal | AutoplayDispatch;

type Operation<A, O> = (input: Observation & A) => Effect.Effect<Receipt<O>>;
export type MapRead<Q, T> = Operation<Q, Read<T>>;
type AutoplayChange = Operation<
  { expected: AutoplayEvidence; options: AutoplayOptions },
  AutoplayWrite
>;

/** Typed facts and conditional sends only. The host correlates every native response. */
export interface Controller {
  readonly game: {
    readonly turnObserve: Operation<unknown, Read<TurnEvidence>>;
    readonly notificationsObserve?: Operation<NotificationsInput, Read<NotificationsEvidence>>;
    readonly unitReady?: Operation<UnitInput, Read<Unit>>;
    readonly unitPath?: Operation<UnitPathQuery, Read<UnitPathEvidence>>;
    readonly cityReady?: Operation<CityInput, Read<City>>;
    readonly mapVisibility?: MapRead<VisibilityQuery, VisibilityEvidence>;
    readonly mapGrid?: MapRead<VisibilityQuery, MapGridEvidence>;
    readonly mapSummary?: MapRead<MapSummaryQuery, MapSummaryEvidence>;
    readonly autoplayObserve: Operation<unknown, Read<AutoplayEvidence>>;
    /** Independent Controller bindings omit the sender even when a turn is ready. */
    readonly turnSend?: Operation<{ expected: TurnEvidence }, Refusal | TurnDispatch>;
    /** Only the daemon's Civ 7 Operations dependency receives these mutation capabilities. */
    readonly beginObserve?: Operation<unknown, Read<BeginEvidence>>;
    readonly beginSend?: Operation<{ expected: BeginEvidence }, Refusal | LifecycleDispatch>;
    readonly restartObserve?: Operation<{ expectedPlayerId: number }, Read<RestartEvidence>>;
    readonly restartSend?: Operation<{ expected: RestartEvidence }, Refusal | LifecycleDispatch>;
    readonly returnToMenuObserve?: Operation<unknown, Read<ReturnToMenuEvidence>>;
    readonly returnToMenuSend?: Operation<
      { expected: ReturnToMenuEvidence },
      Refusal | LifecycleDispatch
    >;
    readonly autoplayConfigure?: AutoplayChange;
    readonly autoplayStart?: AutoplayChange;
    readonly autoplayStop?: AutoplayChange;
  };
}
