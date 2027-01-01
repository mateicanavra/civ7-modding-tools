import {
  type AutoplayEvidence,
  type AutoplayOptions,
  type ControllerRequest,
  type GameReply,
  type GameRequest,
  matchesTicket,
  type PingReply,
  type PingRequest,
  parseBegin,
  parseCompletion,
  parseGameReply,
  parseReply,
  parseShellReply,
  parseSubmission,
  type ShellReply,
  type ShellRequest,
  type Ticket,
  type TurnEvidence,
} from "@civ7/controller-wire";
import { Effect, Tracer } from "effect";

type Target = Readonly<{ realm: "game" | "shell"; boot: string; epoch: number }>;
type Call = Readonly<{ requestId: string; target: Target }>;
type ShellResult<K extends ShellReply["operation"]> = Extract<
  ShellReply,
  { operation: K }
>["result"];
type Eligibility = Extract<ShellRequest, { operation: "shell.mapEligibility" }>["input"];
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

function prepare(request: ControllerRequest) {
  const token = crypto.randomUUID();
  const encoded = JSON.stringify({ token, request });
  parseSubmission(JSON.parse(encoded));
  return { token, command: `globalThis.Civ7ControllerV1.begin(${encoded})` };
}

type Attempt =
  | { outcome: "unavailable" }
  | { outcome: "ticket"; ticket: Ticket; epoch: number; stateId?: string }
  | { outcome: "ready"; reply: unknown }
  | { outcome: "pending" | "missing" | "not-dispatched" | "indeterminate" }
  | {
      outcome: "invalid";
      rejection:
        | "invalid-context"
        | "empty"
        | "multiple"
        | "non-json"
        | "state-changed"
        | "invalid-ticket"
        | "envelope";
    };

// Classify the response inside the timing boundary. Neither the transport
// error nor untrusted output is a span attribute or a failed span's cause.
function execute(
  connection: Connection,
  execution: Execution,
  phase: { name: "tuner.begin" } | { name: "tuner.take"; stateId: string | undefined },
  traced: boolean,
  decode: (raw: unknown, response: ExecutionResult) => Attempt
) {
  const attempt = Effect.map(Effect.result(connection.execute(execution)), (result): Attempt => {
    if (result._tag === "Failure") {
      return {
        outcome:
          result.failure.dispatchStatus === "not-dispatched" ? "not-dispatched" : "indeterminate",
      };
    }
    const { state, connectionEpoch: epoch, output } = result.success;
    if (
      state.name !== "App UI" ||
      !Number.isSafeInteger(epoch) ||
      epoch < 1 ||
      (execution.expectedConnectionEpoch !== undefined &&
        execution.expectedConnectionEpoch !== epoch)
    )
      return { outcome: "invalid", rejection: "invalid-context" };
    // A transition can change App UI state and return malformed output on the same take.
    if (phase.name === "tuner.take" && state.id !== phase.stateId)
      return { outcome: "invalid", rejection: "state-changed" };
    if (output.length === 0) return { outcome: "invalid", rejection: "empty" };
    if (output.length !== 1) return { outcome: "invalid", rejection: "multiple" };
    let raw: unknown;
    try {
      raw = JSON.parse(output[0]);
    } catch {
      return { outcome: "invalid", rejection: "non-json" };
    }
    try {
      return decode(raw, result.success);
    } catch {
      return { outcome: "invalid", rejection: "envelope" };
    }
  });
  return traced
    ? attempt.pipe(
        Effect.tap((result) =>
          Effect.annotateCurrentSpan({
            "tuner.outcome": result.outcome,
            ...(result.outcome === "invalid" ? { "tuner.rejection": result.rejection } : {}),
          })
        ),
        Effect.withSpan(phase.name, { captureStackTrace: false })
      )
    : attempt;
}

function collect(
  connection: Connection,
  { ticket, epoch, stateId }: Extract<Attempt, { outcome: "ticket" }>,
  traced: boolean
) {
  return Effect.gen(function* () {
    const command = `globalThis.Civ7ControllerV1.take(${JSON.stringify(ticket)})`;
    // Only an explicit, correlated pending response permits another read.
    for (const delay of [0, 16, 32, 64, 128, 256, 512]) {
      if (delay) yield* Effect.sleep(delay);
      const result = yield* execute(
        connection,
        {
          command,
          state: { role: "app-ui" },
          expectedConnectionEpoch: epoch,
        },
        { name: "tuner.take", stateId },
        traced,
        (raw) => {
          if (raw && typeof raw === "object" && "status" in raw) {
            if ("ticket" in raw && !matchesTicket(ticket, raw.ticket))
              return { outcome: "invalid", rejection: "invalid-ticket" };
            if (
              (raw.status === "missing" || raw.status === "expired") &&
              Object.keys(raw).length === 1
            )
              return { outcome: "missing" };
            if (raw.status === "failed" && "ticket" in raw && Object.keys(raw).length === 2)
              return { outcome: "missing" };
          }
          const completion = parseCompletion(ticket, raw);
          return completion.status === "ready"
            ? { outcome: "ready", reply: completion.reply }
            : { outcome: "pending" };
        }
      );
      if (result.outcome === "ready") return result.reply;
      if (result.outcome !== "pending") return;
    }
  }).pipe(Effect.timeout(2000));
}

// Classify only the decoded reply. A setter returning does not prove readiness,
// and a host return says nothing about the loaded world.
function exchangeOutcome(receipt: Receipt<{ kind: string }>) {
  if (receipt.status !== "matched") return receipt.status;
  const { value } = receipt;
  if (value.kind === "observed" || value.kind === "shell") return "observed";
  // A matched Controller reply can itself report uncertainty about the native call.
  if (value.kind === "indeterminate") return "native-indeterminate";
  // Only a validated, explicit return distinguishes the call from a legacy reply.
  if ("returned" in value) {
    if (value.kind === "unknown" && value.returned === "void") return "unknown-void";
    if (value.kind === "dispatched" && value.returned === true) return "dispatched-true";
  }
  if (value.kind === "applied" || value.kind === "unknown" || value.kind === "dispatched")
    return value.kind;
  if (value.kind === "partial" && "setupWrites" in value)
    return value.setupWrites === "observed" ? "partial-observed" : "partial-possible";
  if (value.kind === "returned" && "accepted" in value)
    return value.accepted ? "returned-true" : "returned-false";
  if (
    value.kind === "unavailable" ||
    (value.kind === "refused" && "reason" in value && value.reason === "unavailable")
  )
    return "unavailable";
  return "refused";
}

function exchange<T extends { kind: string }>(
  connection: Connection,
  request: ControllerRequest,
  target: Target | undefined,
  decode: (data: unknown) => { boot: string; value: T }
): Effect.Effect<Receipt<T>> {
  const run = (traced: boolean): Effect.Effect<Receipt<T>> =>
    Effect.gen(function* () {
      if (
        target &&
        (request.realm !== target.realm || !Number.isSafeInteger(target.epoch) || target.epoch < 1)
      ) {
        return refused;
      }
      const prepared = yield* Effect.result(Effect.try(() => prepare(request)));
      if (prepared._tag === "Failure") return refused;
      const submission = yield* execute(
        connection,
        {
          command: prepared.success.command,
          state: { role: "app-ui" },
          ...(target ? { expectedConnectionEpoch: target.epoch } : {}),
        },
        { name: "tuner.begin" },
        traced,
        (raw, response) => {
          const ticket = parseBegin(raw, prepared.success.token, request);
          if ("status" in ticket) return { outcome: ticket.status };
          return {
            outcome: "ticket",
            ticket,
            epoch: response.connectionEpoch,
            stateId: response.state.id,
          };
        }
      );
      if (submission.outcome === "unavailable") return unavailable;
      if (submission.outcome !== "ticket")
        return submission.outcome === "not-dispatched" ? unavailable : indeterminate;
      // Once submitted, even an unsent collection command leaves the original
      // outcome unknown. Never feed that failure through admission handling.
      const result = yield* Effect.result(collect(connection, submission, traced));
      if (result._tag === "Failure" || result.success === undefined) return indeterminate;
      const reply = yield* Effect.result(Effect.try(() => decode(result.success)));
      if (reply._tag === "Failure" || reply.success.boot !== submission.ticket.boot)
        return indeterminate;
      const { boot, value } = reply.success;
      // A validated replacement reply is a refusal, not permission to target the new boot.
      if (target && boot !== target.boot) return refused;
      return {
        status: "matched" as const,
        requestId: request.requestId,
        target: { realm: request.realm, boot, epoch: submission.epoch },
        value,
      };
    });
  const method = request.operation;
  const selected =
    method === "instance.ping" ||
    method === "game.autoplayObserve" ||
    method === "game.mapSummary" ||
    method === "game.beginObserve" ||
    method === "game.beginSend" ||
    method === "game.returnToMenuObserve" ||
    method === "game.returnToMenuSend" ||
    method === "game.restartObserve" ||
    method === "game.restartSend" ||
    method === "shell.exitToDesktop" ||
    method === "shell.namedInspect" ||
    method === "shell.namedApply" ||
    method === "shell.namedHost" ||
    method === "shell.setupInspect" ||
    method === "shell.setupApply" ||
    method === "shell.hostStart";
  if (!selected) return run(false);
  // Only continue a sampled host trace. A ready envelope still needs a valid reply.
  return Effect.flatMap(Effect.serviceOption(Tracer.ParentSpan), (parent) => {
    if (parent._tag === "None" || !parent.value.sampled) return run(false);
    return run(true).pipe(
      Effect.tap((receipt) =>
        Effect.annotateCurrentSpan("controller.outcome", exchangeOutcome(receipt))
      ),
      Effect.withSpan("controller.exchange", {
        captureStackTrace: false,
        attributes: { "controller.method": method },
      })
    );
  });
}

type Payload<T> = T extends GameRequest | ShellRequest ? Pick<T, "operation" | "input"> : never;
type GameCommand = Payload<GameRequest>;

function shellStep<T extends { kind: string }>(
  connection: Connection,
  { requestId, target }: Call,
  command: Payload<ShellRequest>,
  select: (reply: ShellReply) => T | undefined
): Effect.Effect<Receipt<T>> {
  let request: ShellRequest;
  let admitted: Target;
  try {
    admitted = { realm: target.realm, epoch: target.epoch, boot: target.boot };
    request = structuredClone({
      version: 1,
      requestId,
      realm: "shell",
      expectedBoot: admitted.boot,
      ...command,
    } as const);
  } catch {
    return Effect.succeed(refused);
  }
  return exchange(connection, request, admitted, (data) => {
    const reply = parseShellReply(request, data);
    const value = select(reply);
    if (!value) throw new Error("Mismatched shell result");
    return { boot: reply.boot, value };
  });
}
type ShellInput<K extends ShellRequest["operation"]> = Extract<
  ShellRequest,
  { operation: K }
>["input"];

function game<T extends { kind: string }>(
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
    shell: {
      sessionObserve: ({ requestId, target, ...input }: Call) =>
        shellStep(
          connection,
          { requestId, target },
          { operation: "shell.sessionObserve", input },
          (reply) => (reply.operation === "shell.sessionObserve" ? reply.result : undefined)
        ),
      moduleStatus({
        requestId,
        target,
        moduleIds,
      }: Call & { moduleIds: readonly string[] }): Effect.Effect<
        Receipt<ShellResult<"shell.moduleStatus">>
      > {
        if (!target || !Array.isArray(moduleIds)) return Effect.succeed(refused);
        const admitted = { realm: target.realm, boot: target.boot, epoch: target.epoch };
        const request: ShellRequest = {
          version: 1,
          realm: "shell",
          operation: "shell.moduleStatus",
          requestId,
          expectedBoot: admitted.boot,
          input: { moduleIds: [...moduleIds] },
        };
        return exchange(connection, request, admitted, (data) => {
          const reply = parseShellReply(request, data);
          if (reply.operation !== request.operation) throw new Error("Mismatched module status");
          return { boot: reply.boot, value: reply.result };
        });
      },
      mapSelection({
        requestId,
        target,
      }: Call): Effect.Effect<Receipt<ShellResult<"shell.mapSelection">>> {
        if (!target) return Effect.succeed(refused);
        const admitted = { realm: target.realm, boot: target.boot, epoch: target.epoch };
        const request: ShellRequest = {
          version: 1,
          realm: "shell",
          operation: "shell.mapSelection",
          requestId,
          expectedBoot: admitted.boot,
          input: {},
        };
        return exchange(connection, request, admitted, (data) => {
          const reply = parseShellReply(request, data);
          if (reply.operation !== request.operation) throw new Error("Mismatched shell selection");
          return { boot: reply.boot, value: reply.result };
        });
      },
      mapEligibility({
        requestId,
        target,
        desiredScript,
      }: Call & Eligibility): Effect.Effect<Receipt<ShellResult<"shell.mapEligibility">>> {
        if (!target) return Effect.succeed(refused);
        const admitted = { realm: target.realm, boot: target.boot, epoch: target.epoch };
        const request: ShellRequest = {
          version: 1,
          realm: "shell",
          operation: "shell.mapEligibility",
          requestId,
          expectedBoot: admitted.boot,
          input: { desiredScript },
        };
        return exchange(connection, request, admitted, (data) => {
          const reply = parseShellReply(request, data);
          if (reply.operation !== request.operation)
            throw new Error("Mismatched shell eligibility");
          return { boot: reply.boot, value: reply.result };
        });
      },
    },
    game: {
      sessionObserve: ({ requestId, target, ...input }: Call) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.sessionObserve", input },
          (reply) => (reply.operation === "game.sessionObserve" ? reply.result : undefined)
        ),
      mapSummary: ({ requestId, target, expectedPlayerId }: Call & Query<"game.mapSummary">) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.mapSummary", input: { expectedPlayerId } },
          (r) => (r.operation === "game.mapSummary" ? r.result : undefined)
        ),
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
    shell: {
      ...base.shell,
      exitToDesktop: ({ requestId, target, ...input }: Call) =>
        shellStep(
          connection,
          { requestId, target },
          { operation: "shell.exitToDesktop", input },
          (reply) => (reply.operation === "shell.exitToDesktop" ? reply.result : undefined)
        ),
      setupInspect: ({ requestId, target, ...input }: Call & ShellInput<"shell.setupInspect">) =>
        shellStep(
          connection,
          { requestId, target },
          { operation: "shell.setupInspect", input },
          (reply) => (reply.operation === "shell.setupInspect" ? reply.result : undefined)
        ),
      setupApply: ({ requestId, target, ...input }: Call & ShellInput<"shell.setupApply">) =>
        shellStep(
          connection,
          { requestId, target },
          { operation: "shell.setupApply", input },
          (reply) => (reply.operation === "shell.setupApply" ? reply.result : undefined)
        ),
      hostStart: ({ requestId, target, ...input }: Call & ShellInput<"shell.hostStart">) =>
        shellStep(
          connection,
          { requestId, target },
          { operation: "shell.hostStart", input },
          (reply) => (reply.operation === "shell.hostStart" ? reply.result : undefined)
        ),
      namedInspect: ({ requestId, target, ...input }: Call & ShellInput<"shell.namedInspect">) =>
        shellStep(
          connection,
          { requestId, target },
          { operation: "shell.namedInspect", input },
          (reply) => (reply.operation === "shell.namedInspect" ? reply.result : undefined)
        ),
      namedApply: ({ requestId, target, ...input }: Call & ShellInput<"shell.namedApply">) =>
        shellStep(
          connection,
          { requestId, target },
          { operation: "shell.namedApply", input },
          (reply) => (reply.operation === "shell.namedApply" ? reply.result : undefined)
        ),
      namedHost: ({ requestId, target, ...input }: Call & ShellInput<"shell.namedHost">) =>
        shellStep(
          connection,
          { requestId, target },
          { operation: "shell.namedHost", input },
          (reply) => (reply.operation === "shell.namedHost" ? reply.result : undefined)
        ),
    },
    game: {
      ...base.game,
      beginObserve: ({ requestId, target, ...input }: Call & Query<"game.beginObserve">) =>
        game(connection, { requestId, target }, { operation: "game.beginObserve", input }, (r) =>
          r.operation === "game.beginObserve" ? r.result : undefined
        ),
      beginSend: ({ requestId, target, ...input }: Call & Query<"game.beginSend">) =>
        game(connection, { requestId, target }, { operation: "game.beginSend", input }, (r) =>
          r.operation === "game.beginSend" ? r.result : undefined
        ),
      returnToMenuObserve: ({
        requestId,
        target,
        ...input
      }: Call & Query<"game.returnToMenuObserve">) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.returnToMenuObserve", input },
          (r) => (r.operation === "game.returnToMenuObserve" ? r.result : undefined)
        ),
      returnToMenuSend: ({ requestId, target, ...input }: Call & Query<"game.returnToMenuSend">) =>
        game(
          connection,
          { requestId, target },
          { operation: "game.returnToMenuSend", input },
          (r) => (r.operation === "game.returnToMenuSend" ? r.result : undefined)
        ),
      restartObserve: ({ requestId, target, ...input }: Call & Query<"game.restartObserve">) =>
        game(connection, { requestId, target }, { operation: "game.restartObserve", input }, (r) =>
          r.operation === "game.restartObserve" ? r.result : undefined
        ),
      restartSend: ({ requestId, target, ...input }: Call & Query<"game.restartSend">) =>
        game(connection, { requestId, target }, { operation: "game.restartSend", input }, (r) =>
          r.operation === "game.restartSend" ? r.result : undefined
        ),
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
