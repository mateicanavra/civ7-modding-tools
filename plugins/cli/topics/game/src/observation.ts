import type { Client } from "@civ7/play/client";
import { Data, Effect } from "effect";
import { connection, type GameContext, type Identify } from "./services.js";

type Confirmed<T> = Extract<Awaited<T>, { status: "confirmed"; value: unknown }>["value"];
type Notifications = Confirmed<ReturnType<Client["notifications"]["current"]>>;
type City = Confirmed<ReturnType<Client["city"]["ready"]>>;
type Unit = Confirmed<ReturnType<Client["unit"]["ready"]>>;
type Component = City["cityId"];

class ObservationFailed extends Data.TaggedError("ObservationFailed")<{
  readonly source: "notifications" | "unit" | "city";
  readonly message: string;
}> {}

class ObservationChanged extends Data.TaggedError("ObservationChanged") {
  override readonly message = "The turn or player changed during observation.";
}

function sameComponent(expected: Component | null, actual: Component) {
  return (
    expected !== null &&
    expected.type !== undefined &&
    expected.type > 0 &&
    expected.type === actual.type &&
    expected.owner === actual.owner &&
    expected.id === actual.id
  );
}

function matchesCity(hud: Notifications, city: City) {
  if (hud.selectedCityId) return sameComponent(hud.selectedCityId, city.cityId);
  const decision = hud.nextDecision;
  return (
    decision?.isEndTurnBlocking &&
    decision.notificationId.owner === hud.playerId &&
    sameComponent(hud.blockingNotificationId, decision.notificationId) &&
    sameComponent(decision.target, city.cityId)
  );
}

interface ReadOptions {
  maxNotifications: number;
  includeUnit: boolean;
  includeCity: boolean;
  radius: number;
  maxOperations: number;
}

export function observePlay(
  identify: Identify,
  { clients, resources }: Pick<GameContext<{}>, "clients" | "resources">,
  options: ReadOptions
) {
  return Effect.gen(function* () {
    const { invocation, observedTurn } = yield* identify(resources.get(connection), "read");
    const play = clients.play.withInvocation({ invocation });
    const current = yield* play.notifications.current({
      requestId: crypto.randomUUID(),
      maxNotifications: options.maxNotifications,
    });
    if (current.status !== "confirmed")
      return yield* new ObservationFailed({ source: "notifications", message: current.reason });
    const hud = current.value;
    if (hud.playerId !== invocation.playerId || hud.turn !== observedTurn)
      return yield* new ObservationChanged();
    let readyUnit: Unit | null = null;
    let readyCity: City | null = null;
    if (options.includeUnit && hud.firstReadyUnitId) {
      const result = yield* play.unit.ready({
        requestId: crypto.randomUUID(),
        unitId: hud.firstReadyUnitId,
        radius: options.radius,
        maxOperations: options.maxOperations,
      });
      if (result.status !== "confirmed")
        return yield* new ObservationFailed({ source: "unit", message: result.reason });
      readyUnit = result.value;
    }
    if (options.includeCity) {
      // Let Controller resolve the current selection or blocker before comparing it to the HUD.
      const result = yield* play.city.ready({
        requestId: crypto.randomUUID(),
        maxOperations: options.maxOperations,
      });
      if (result.status !== "confirmed")
        return yield* new ObservationFailed({ source: "city", message: result.reason });
      if (!matchesCity(hud, result.value))
        return yield* new ObservationFailed({
          source: "city",
          message: "The city changed or could not be matched to the current HUD.",
        });
      readyCity = result.value;
    }
    // Never combine individually valid reads from a replaced player or turn.
    if (
      [readyUnit, readyCity].some(
        (value) => value && (value.playerId !== hud.playerId || value.turn !== hud.turn)
      )
    ) {
      return yield* new ObservationChanged();
    }

    return { target: invocation.target, hud, readyUnit, readyCity };
  });
}
