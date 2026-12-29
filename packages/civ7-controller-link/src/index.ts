import {
  type AutoplayEvidence,
  type AutoplayOptions,
  type GameReply,
  type GameRequest,
  type PingReply,
  type PingRequest,
  parseCompletion,
  parseGameReply,
  parseReply,
  parseSubmission,
  parseTicket,
  type Ticket,
  type TurnEvidence,
} from "@civ7/controller-wire";
import { Effect } from "effect";

type Target = Readonly<{ realm: "game" | "shell"; boot: string; epoch: number }>;
type Call = Readonly<{ requestId: string; target: Target }>;
type Query<K extends GameRequest["operation"]> = Extract<GameRequest, { operation: K }>["input"];
type Receipt<T> =
  | Readonly<{ status: "matched"; requestId: string; target: Target; value: T }>
  | Readonly<{ status: "unavailable" | "refused" | "indeterminate" }>;
type Write = Call & { expected: AutoplayEvidence; options: AutoplayOptions };
type Execution = Readonly<{
  command: string;
  state: { role: "app-ui" };
  expectedConnectionEpoch?: number;
}>;
type ExecutionResult = Readonly<{
  connectionEpoch: number;
  state: { name: string; id?: string };
  output: readonly string[];
}>;

/** The host lends its ready Tuner operation, never its provider or its connection settings. */
export type Connection = {
  execute: (
    request: Execution
  ) => Effect.Effect<ExecutionResult, { readonly dispatchStatus?: string }>;
};

const refused = { status: "refused" } as const;
const unavailable = { status: "unavailable" } as const;
const indeterminate = { status: "indeterminate" } as const;

function prepare(request: PingRequest | GameRequest) {
  const token = crypto.randomUUID();
  const encoded = JSON.stringify({ token, request });
  parseSubmission(JSON.parse(encoded));
  return { token, command: `globalThis.Civ7ControllerV1.begin(${encoded})` };
}

function collect(
  connection: Connection,
  ticket: Ticket,
  epoch: number,
  stateId: string | undefined
) {
  return Effect.gen(function* () {
    const command = `globalThis.Civ7ControllerV1.take(${JSON.stringify(ticket)})`;
    // Most calls have settled by the next App UI frame. Only an explicit,
    // correlated pending response permits another read of this same slot.
    for (const delay of [0, 16, 32, 64, 128, 256, 512]) {
      if (delay) yield* Effect.sleep(delay);
      const response = yield* connection.execute({
        command,
        state: { role: "app-ui" },
        expectedConnectionEpoch: epoch,
      });
      if (
        response.connectionEpoch !== epoch ||
        response.state.name !== "App UI" ||
        response.state.id !== stateId ||
        response.output.length !== 1
      )
        return;
      const completion = yield* Effect.try(() =>
        parseCompletion(ticket, JSON.parse(response.output[0]))
      );
      if (completion.status === "ready") return completion.reply;
    }
  }).pipe(Effect.timeout(2000));
}

function exchange<T>(
  connection: Connection,
  request: PingRequest | GameRequest,
  target: Target | undefined,
  decode: (data: unknown) => { boot: string; value: T }
): Effect.Effect<Receipt<T>> {
  return Effect.gen(function* () {
    if (
      target &&
      (request.realm !== target.realm || !Number.isSafeInteger(target.epoch) || target.epoch < 1)
    ) {
      return refused;
    }
    const prepared = yield* Effect.result(Effect.try(() => prepare(request)));
    if (prepared._tag === "Failure") return refused;
    const delivery = yield* Effect.result(
      connection.execute({
        command: prepared.success.command,
        state: { role: "app-ui" },
        ...(target ? { expectedConnectionEpoch: target.epoch } : {}),
      })
    );
    if (delivery._tag === "Failure") {
      return delivery.failure.dispatchStatus === "not-dispatched" ? unavailable : indeterminate;
    }
    const { state, connectionEpoch: epoch, output } = delivery.success;
    if (
      state.name !== "App UI" ||
      !Number.isSafeInteger(epoch) ||
      epoch < 1 ||
      (target && target.epoch !== epoch) ||
      output.length !== 1
    )
      return indeterminate;
    const ticket = yield* Effect.result(
      Effect.try(() => parseTicket(JSON.parse(output[0]), prepared.success.token, request))
    );
    if (ticket._tag === "Failure") return indeterminate;
    // Once submitted, even an unsent collection command leaves the original
    // outcome unknown. Never feed that failure through admission handling.
    const result = yield* Effect.result(collect(connection, ticket.success, epoch, state.id));
    if (result._tag === "Failure" || result.success === undefined) return indeterminate;
    const reply = yield* Effect.result(Effect.try(() => decode(result.success)));
    if (reply._tag === "Failure" || reply.success.boot !== ticket.success.boot)
      return indeterminate;
    const { boot, value } = reply.success;
    // A validated replacement reply is a refusal, not permission to target the new boot.
    if (target && boot !== target.boot) return refused;
    return {
      status: "matched" as const,
      requestId: request.requestId,
      target: { realm: request.realm, boot, epoch },
      value,
    };
  });
}

type Payload<T> = T extends GameRequest ? Pick<T, "operation" | "input"> : never;
type GameCommand = Payload<GameRequest>;

function game<T>(
  connection: Connection,
  { requestId, target }: Call,
  command: GameCommand,
  select: (reply: GameReply) => T | undefined
): Effect.Effect<Receipt<T>> {
  // An Effect may run after the caller has selected a different document or edited its settings.
  // Snapshot evidence and transport identity together, before returning the deferred send.
  let admitted: Target;
  let request: GameRequest;
  try {
    admitted = { realm: target.realm, epoch: target.epoch, boot: target.boot };
    request = structuredClone({
      version: 1,
      requestId,
      realm: "game",
      expectedBoot: admitted.boot,
      ...command,
    } as const);
  } catch {
    return Effect.succeed(refused);
  }
  return exchange(connection, request, admitted, (data) => {
    const reply = parseGameReply(request, data);
    const value = select(reply);
    if (!value) throw new Error("Mismatched Controller result");
    return { boot: reply.boot, value };
  });
}

/** Independent callers can discover the document and read game state. */
export function createController(connection: Connection) {
  return {
    instance: {
      ping({
        requestId,
        realm = "game",
      }: {
        requestId: string;
        realm?: Target["realm"];
      }): Effect.Effect<Receipt<PingReply["result"]>> {
        const request = {
          version: 1,
          operation: "instance.ping",
          requestId,
          realm,
          discover: true,
        } as const;
        return exchange(connection, request, undefined, (data) => {
          const reply = parseReply(request, data);
          return { boot: reply.boot, value: reply.result };
        });
      },
    },
    game: {
      mapGrid: ({ requestId, target, expectedPlayerId, bounds }: Call & Query<"game.mapGrid">) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.mapGrid", input: { expectedPlayerId, bounds } },
          (r) => (r.operation === "game.mapGrid" ? r.result : undefined)
        ),
      mapVisibility: ({
        requestId,
        target,
        expectedPlayerId,
        bounds,
      }: Call & Query<"game.mapVisibility">) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.mapVisibility", input: { expectedPlayerId, bounds } },
          (r) => (r.operation === "game.mapVisibility" ? r.result : undefined)
        ),
      turnObserve: (call: Call) =>
        game(connection, call, { operation: "game.turnObserve", input: {} }, (r) =>
          r.operation === "game.turnObserve" ? r.result : undefined
        ),
      autoplayObserve: (call: Call) =>
        game(connection, call, { operation: "game.autoplayObserve", input: {} }, (r) =>
          r.operation === "game.autoplayObserve" ? r.result : undefined
        ),
      notificationsObserve: ({
        requestId,
        target,
        maxNotifications,
      }: Call & Query<"game.notificationsObserve">) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.notificationsObserve", input: { maxNotifications } },
          (r) => (r.operation === "game.notificationsObserve" ? r.result : undefined)
        ),
      unitPath: ({
        requestId,
        target,
        expectedPlayerId,
        unitId,
        destination,
      }: Call & Query<"game.unitPath">) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.unitPath", input: { expectedPlayerId, unitId, destination } },
          (r) => (r.operation === "game.unitPath" ? r.result : undefined)
        ),
      unitReady: ({
        requestId,
        target,
        unitId,
        radius,
        maxOperations,
      }: Call & Query<"game.unitReady">) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.unitReady", input: { unitId, radius, maxOperations } },
          (r) => (r.operation === "game.unitReady" ? r.result : undefined)
        ),
      cityReady: ({ requestId, target, cityId, maxOperations }: Call & Query<"game.cityReady">) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.cityReady", input: { cityId, maxOperations } },
          (r) => (r.operation === "game.cityReady" ? r.result : undefined)
        ),
    },
  };
}

/** Only the managed host projects shared writes into its service dependency. */
export function createSharedController(connection: Connection) {
  const base = createController(connection);
  const change =
    (operation: "game.autoplayStart" | "game.autoplayStop" | "game.autoplayConfigure") =>
    (call: Write) =>
      game(
        connection,
        call,
        { operation, input: { expected: call.expected, options: call.options } },
        (r) => (r.operation === operation ? r.result : undefined)
      );
  return {
    instance: base.instance,
    game: {
      ...base.game,
      turnSend: (call: Call & { expected: TurnEvidence }) =>
        game(
          connection,
          call,
          { operation: "game.turnSend", input: { expected: call.expected } },
          (r) => (r.operation === "game.turnSend" ? r.result : undefined)
        ),
      autoplayConfigure: change("game.autoplayConfigure"),
      autoplayStart: change("game.autoplayStart"),
      autoplayStop: change("game.autoplayStop"),
    },
  };
}
