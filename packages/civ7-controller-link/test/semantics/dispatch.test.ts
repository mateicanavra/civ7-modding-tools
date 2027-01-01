import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { type Connection, createController, createSharedController } from "@civ7/controller-link";
import type { StudioSetup } from "@civ7/controller-wire";
import { Effect, Tracer } from "effect";

const target = { realm: "game", boot: "first", epoch: 3 } as const;
const call = { requestId: "turn-check", target };
const expected = {
  turn: 41,
  playerId: 0,
  hasSentTurnComplete: false,
  canUnreadyTurn: false,
  endTurnDisabled: false,
  autoplayActive: false,
  canEndTurn: true,
};
const sent = { kind: "dispatched", before: expected, applied: [{ field: "endTurn", value: true }] };
const reply = {
  version: 1,
  realm: "game",
  requestId: call.requestId,
  boot: target.boot,
  operation: "game.turnSend",
  result: sent,
};
function delivery(output: string[], connectionEpoch = 3, name = "App UI") {
  return Effect.succeed({ output, connectionEpoch, state: { name } });
}

type Execution = Parameters<Connection["execute"]>[0];
type Ticket = { token: string; operation: string; requestId: string; realm: string; boot: string };
type Response = { output: string; epoch?: number; boot?: string };

// Evaluate the host commands as Tuner does, without awaiting a Promise.
function peer(
  respond: (request: Record<string, unknown>, execution: Execution) => Response,
  collect?: (
    ticket: Ticket,
    ready: string,
    execution: Execution
  ) => ReturnType<Connection["execute"]>
): Connection {
  let ticket: Ticket;
  let ready: string;
  return {
    execute(execution) {
      const controller = {
        begin({ token, request }: { token: string; request: Omit<Ticket, "boot" | "token"> }) {
          const response = respond(JSON.parse(JSON.stringify(request)), execution);
          ticket = {
            token,
            operation: request.operation,
            realm: request.realm,
            requestId: request.requestId,
            boot: response.boot ?? target.boot,
          };
          ready = `{"ticket":${JSON.stringify(ticket)},"status":"ready","reply":${response.output}}`;
          return delivery([JSON.stringify(ticket)], response.epoch);
        },
        take(raw: unknown) {
          assert.equal(execution.expectedConnectionEpoch, target.epoch);
          assert.deepEqual(JSON.parse(JSON.stringify(raw)), ticket);
          return collect ? collect(ticket, ready, execution) : delivery([ready]);
        },
      };
      return runInNewContext(execution.command, { Civ7ControllerV1: controller });
    },
  };
}

test("only the shared binding exposes mutations", () => {
  const connection: Connection = { execute: () => assert.fail("unexpected transport call") };
  const independent = createController(connection);
  const shared = createSharedController(connection);
  assert.equal(typeof independent.instance.ping, "function");
  assert.equal(typeof independent.game.turnObserve, "function");
  assert.equal(typeof independent.game.autoplayObserve, "function");
  const writes = [
    "turnSend",
    "beginSend",
    "restartSend",
    "returnToMenuSend",
    "autoplayConfigure",
    "autoplayStart",
    "autoplayStop",
  ] as const;
  for (const method of writes) {
    assert.equal(method in independent.game, false, method);
    assert.equal(typeof shared.game[method], "function", method);
  }
});

test("Restart pins the observed game and never resubmits a lost collection", async () => {
  const evidence = {
    playerId: 0,
    observerId: 0,
    turn: 3,
    mapScript: "ordinary.js",
    loadingState: "GameStarted" as const,
    previousAgeCount: 0,
    isSavedGame: false,
    isNetworkMultiplayer: false,
    isHotseat: false,
    isMultiplayer: false,
  };
  const operations: unknown[] = [];
  const c = createSharedController(
    peer(
      (request, execution) => {
        assert.equal(execution.expectedConnectionEpoch, target.epoch);
        assert.equal(request.expectedBoot, target.boot);
        const { operation } = request;
        operations.push(operation);
        const read = operation === "game.restartObserve";
        assert.deepEqual(request.input, read ? { expectedPlayerId: 0 } : { expected: evidence });
        const result = read ? { kind: "observed", evidence } : { kind: "dispatched" };
        return { output: JSON.stringify({ ...reply, operation, result }) };
      },
      (ticket, ready) =>
        ticket.operation === "game.restartSend"
          ? Effect.fail({ dispatchStatus: "not-dispatched" })
          : delivery([ready])
    )
  );
  const read = await Effect.runPromise(c.game.restartObserve({ ...call, expectedPlayerId: 0 }));
  assert.deepEqual(read, { status: "matched", ...call, value: { kind: "observed", evidence } });
  const mutable = structuredClone(evidence);
  const send = c.game.restartSend({ ...call, expected: mutable });
  mutable.turn++;
  assert.deepEqual(await Effect.runPromise(send), { status: "indeterminate" });
  const extra = { ...call, expected: evidence, gameSeed: 1 };
  assert.deepEqual(await Effect.runPromise(c.game.restartSend(extra)), { status: "refused" });
  assert.deepEqual(operations, ["game.restartObserve", "game.restartSend"]);
});

test("map summary binds the signed pair to the requested viewer and connection", async () => {
  const operation = "game.mapSummary";
  const evidence = {
    playerId: 2,
    observerId: 2,
    turn: 41,
    mapSize: { width: 9, height: 6 },
    mapScript: "{maps}/maps/large.js",
    loadingState: "WaitingToStart",
    mapSeed: -17,
    gameSeed: 0,
  };
  const value = { kind: "observed", evidence };
  let epoch: number = target.epoch;
  const controller = createController(
    peer((submitted, { expectedConnectionEpoch }) => {
      assert.equal(expectedConnectionEpoch, target.epoch);
      assert.deepEqual(submitted, {
        version: 1,
        realm: "game",
        requestId: call.requestId,
        expectedBoot: target.boot,
        operation,
        input: { expectedPlayerId: 2 },
      });
      return { output: JSON.stringify({ ...reply, operation, result: value }), epoch };
    })
  );
  const input = { ...call, expectedPlayerId: 2 };
  const read = controller.game.mapSummary(input);
  input.expectedPlayerId++;
  for (const sampled of [undefined, false, true]) {
    const { receipt, spans } = await record(read, sampled);
    assert.deepEqual(receipt, { status: "matched", ...call, value });
    assert.deepEqual(
      spans,
      sampled
        ? [
            [
              "controller.exchange",
              { "controller.method": operation, "controller.outcome": "observed" },
            ],
            ["tuner.begin", { "tuner.outcome": "ticket" }],
            ["tuner.take", { "tuner.outcome": "ready" }],
          ]
        : []
    );
  }
  evidence.observerId++;
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
  evidence.observerId--;
  evidence.loadingState = "ready";
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
  evidence.loadingState = "GameStarted";
  epoch++;
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
});

test("grid reads pin the viewer and rectangle and reject incomplete or forged replies", async () => {
  const bounds = { x: 5, y: 2, width: 1, height: 1 };
  const input = { expectedPlayerId: 0, bounds };
  const hidden = { x: 5, y: 2, visibility: "hidden" };
  const evidence = {
    playerId: 0,
    observerId: 0,
    turn: 41,
    mapSize: { width: 6, height: 3 },
    bounds,
    plots: [hidden],
  };
  const value = { kind: "observed", evidence };
  const operation = "game.mapGrid";
  const encode = (plots: unknown[]) =>
    JSON.stringify({
      ...reply,
      operation,
      result: { ...value, evidence: { ...evidence, plots } },
    });
  let output = encode([hidden]);
  let epoch: number = target.epoch;
  const controller = createController(
    peer((submitted, { expectedConnectionEpoch }) => {
      assert.equal(expectedConnectionEpoch, target.epoch);
      assert.deepEqual(submitted, {
        version: 1,
        realm: "game",
        requestId: call.requestId,
        expectedBoot: target.boot,
        operation,
        input,
      });
      return { output, epoch };
    })
  );
  const supplied = structuredClone(input);
  const read = controller.game.mapGrid({ ...call, ...supplied });
  supplied.bounds.x++;
  supplied.expectedPlayerId++;
  assert.deepEqual(await Effect.runPromise(read), { status: "matched", ...call, value });
  for (output of [
    output.slice(0, -1),
    encode([]),
    encode([{ ...hidden, terrainType: "TERRAIN_HILL" }]),
  ]) {
    assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
  }
  output = encode([hidden]);
  epoch++;
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
});

test("visibility snapshots the original bounds and rejects a different connection or boot", async () => {
  const bounds = { x: 2, y: 4, width: 1, height: 1 };
  const input = { ...call, expectedPlayerId: 2, bounds: { ...bounds } };
  const evidence = {
    playerId: 2,
    observerId: 2,
    turn: 42,
    bounds,
    mapSize: { width: 3, height: 5 },
    counts: { hidden: 0, revealed: 0, visible: 1 },
  };
  const value = { kind: "observed", evidence };
  let epoch: number = target.epoch;
  let boot: string = target.boot;
  let reads = 0;
  const controller = createController(
    peer((submitted, { expectedConnectionEpoch }) => {
      reads++;
      assert.equal(expectedConnectionEpoch, target.epoch);
      const request = {
        version: 1,
        realm: "game",
        requestId: call.requestId,
        expectedBoot: target.boot,
        operation: "game.mapVisibility",
        input: { expectedPlayerId: 2, bounds },
      };
      assert.deepEqual(submitted, request);
      const result = boot === target.boot ? value : { kind: "replaced" };
      return {
        output: JSON.stringify({ ...reply, operation: request.operation, boot, result }),
        epoch,
        boot,
      };
    })
  );
  const read = controller.game.mapVisibility(input);
  input.bounds.x = 0;
  assert.deepEqual(await Effect.runPromise(read), { status: "matched", ...call, value });
  epoch++;
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
  epoch = target.epoch;
  boot = "second";
  assert.deepEqual(await Effect.runPromise(read), { status: "refused" });
  assert.equal(reads, 3);
});

test("independent path reads pin the exact unit, destination and connection", async () => {
  const unitId = { owner: 0, id: 7, type: 26 };
  const origin = { x: 8, y: 4 };
  const destination = { x: 0, y: 4 };
  const input = { expectedPlayerId: 0, unitId, destination };
  const evidence = {
    playerId: 0,
    observerId: 0,
    turn: 41,
    mapSize: { width: 9, height: 6 },
    unitId,
    origin,
    destination,
    plots: [origin, destination],
  };
  const result = { kind: "observed", evidence };
  let epoch: number = target.epoch;
  const controller = createController(
    peer((submitted, { expectedConnectionEpoch }) => {
      assert.equal(expectedConnectionEpoch, target.epoch);
      const operation = "game.unitPath";
      const request = {
        version: 1,
        realm: "game",
        requestId: call.requestId,
        expectedBoot: target.boot,
        operation,
        input,
      };
      assert.deepEqual(submitted, request);
      return { output: JSON.stringify({ ...reply, operation, result }), epoch };
    })
  );
  const supplied = structuredClone(input);
  const read = controller.game.unitPath({ ...call, ...supplied });
  supplied.unitId.id++;
  supplied.destination.x++;
  assert.deepEqual(await Effect.runPromise(read), { status: "matched", ...call, value: result });
  epoch++;
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
});

test("shared discovery and write preserve identity across the realm", async () => {
  const calls: Parameters<Connection["execute"]>[0][] = [];
  const connection = peer((value) => {
    if (value.operation === "instance.ping") {
      assert.equal(value.discover, true);
      return {
        output: JSON.stringify({
          ...reply,
          operation: value.operation,
          requestId: value.requestId,
          result: { kind: "observed", gameActive: true },
        }),
      };
    }
    assert.equal(value.expectedBoot, target.boot);
    assert.deepEqual(value.input, { expected });
    return { output: JSON.stringify(reply) };
  });
  const c = createSharedController({
    execute(request) {
      calls.push(request);
      return connection.execute(request);
    },
  });
  const pingId = 'p");throw Error("not data")//';
  const ping = await Effect.runPromise(c.instance.ping({ requestId: pingId }));
  assert.deepEqual(ping, {
    status: "matched",
    target,
    requestId: pingId,
    value: { kind: "observed", gameActive: true },
  });
  const receipt = await Effect.runPromise(c.game.turnSend({ ...call, expected }));
  assert.deepEqual(receipt, { status: "matched", ...call, value: sent });
  assert.deepEqual(
    calls.map((x) => [x.state.role, x.expectedConnectionEpoch]),
    [
      ["app-ui", undefined],
      ["app-ui", 3],
      ["app-ui", 3],
      ["app-ui", 3],
    ]
  );
});

test("invalid calls and stale admission have no native send", async () => {
  let writes = 0;
  const c = createSharedController({
    execute: ({ expectedConnectionEpoch }) => {
      if (expectedConnectionEpoch !== 4) return Effect.fail({ dispatchStatus: "not-dispatched" });
      writes++;
      return delivery([JSON.stringify(reply)], 4);
    },
  });
  for (const [details, status] of [
    [{ ...call, target: { ...target, realm: "shell" } }, "refused"],
    [{ ...call, target: { ...target, epoch: -1 } }, "refused"],
    [{ ...call, requestId: "" }, "refused"],
    [call, "unavailable"],
  ] as const) {
    assert.equal(
      (await Effect.runPromise(c.game.turnSend({ ...details, expected }))).status,
      status
    );
  }
  assert.equal(writes, 0);
});

test("after a possible write, no reply, ambiguity and unfulfilled promises are not permission to retry", async () => {
  const payload = JSON.stringify(reply);
  for (const result of [
    Effect.fail({ dispatchStatus: "indeterminate" }),
    Effect.fail({ dispatchStatus: "dispatched" }),
    delivery([]),
    delivery([payload, payload]),
    delivery(["[object Promise]"]),
    delivery(["{}"]),
    delivery([payload], 4),
    delivery([payload], 3, "Tuner"),
    delivery([JSON.stringify({ ...reply, requestId: "other" })]),
    delivery([JSON.stringify({ ...reply, boot: "replaced" })]),
    delivery([JSON.stringify({ ...reply, result: { ...sent, applied: [] } })]),
  ]) {
    let sends = 0;
    const c = createSharedController({
      execute: () => {
        sends++;
        return result;
      },
    });
    assert.deepEqual(await Effect.runPromise(c.game.turnSend({ ...call, expected })), {
      status: "indeterminate",
    });
    assert.equal(sends, 1);
  }
});

test("a verified refusal from another boot does not retarget a write", async () => {
  const c = createSharedController(
    peer(() => ({
      boot: "next",
      output: JSON.stringify({ ...reply, boot: "next", result: { kind: "replaced" } }),
    }))
  );
  assert.deepEqual(await Effect.runPromise(c.game.turnSend({ ...call, expected })), {
    status: "refused",
  });
});

test("a deferred write uses the admitted connection, document and evidence", async () => {
  const mutable = {
    ...call,
    target: { ...target, epoch: 3, boot: "first" },
    expected: { ...expected },
  };
  const controller = createSharedController(
    peer((input, { expectedConnectionEpoch }) => {
      assert.equal(expectedConnectionEpoch, 3);
      assert.equal(input.expectedBoot, "first");
      assert.deepEqual(input.input, { expected });
      return { output: JSON.stringify(reply) };
    })
  );
  const send = controller.game.turnSend(mutable);
  mutable.target.epoch = 4;
  mutable.target.boot = "next";
  mutable.expected.turn = 42;
  assert.equal((await Effect.runPromise(send)).status, "matched");
});

test("the caller cannot replace the admitted evidence during command serialization", async () => {
  let sends = 0;
  const controller = createSharedController({
    execute: () => {
      sends++;
      return delivery([JSON.stringify(reply)]);
    },
  });
  const invalid = {
    ...expected,
    toJSON() {
      return { ...expected, turn: 100 };
    },
  };
  assert.deepEqual(
    await Effect.runPromise(controller.game.turnSend({ ...call, expected: invalid })),
    { status: "refused" }
  );
  assert.equal(sends, 0);
});

test("only correlated pending permits collection again and never resubmits", async () => {
  for (const settles of [true, false]) {
    let submits = 0;
    let takes = 0;
    const c = createSharedController(
      peer(
        () => {
          submits++;
          return { output: JSON.stringify(reply) };
        },
        (ticket, ready) => {
          takes++;
          return delivery([
            settles && takes === 2 ? ready : JSON.stringify({ ticket, status: "pending" }),
          ]);
        }
      )
    );
    const result = await Effect.runPromise(c.game.turnSend({ ...call, expected }));
    assert.equal(result.status, settles ? "matched" : "indeterminate");
    assert.equal(submits, 1);
    assert.equal(takes, settles ? 2 : 7);
  }
});

test("failed collection leaves the original send uncertain, even when take was never sent", async () => {
  const faults: NonNullable<Parameters<typeof peer>[1]>[] = [
    () => Effect.fail({ dispatchStatus: "not-dispatched" }),
    () => Effect.never,
    () => delivery(["{}"]),
    () => delivery(['{"status":"missing"}']),
    () => delivery(['{"status":"expired"}']),
    (_, ready) => delivery([ready], 4),
    (_, ready) => delivery([ready], 3, "Tuner"),
    (_, ready) =>
      Effect.succeed({
        connectionEpoch: 3,
        state: { name: "App UI", id: "other" },
        output: [ready],
      }),
    (_, ready) => delivery([ready, ready]),
    (ticket) =>
      delivery([
        JSON.stringify({ ticket: { ...ticket, token: crypto.randomUUID() }, status: "pending" }),
      ]),
    (ticket) =>
      delivery([JSON.stringify({ ticket: { ...ticket, boot: "new" }, status: "ready", reply })]),
    (ticket) =>
      delivery([
        JSON.stringify({ ticket, status: "ready", reply: { ...reply, requestId: "other" } }),
      ]),
    (ticket) =>
      delivery([
        JSON.stringify({
          ticket,
          status: "ready",
          reply: { ...reply, result: { ...sent, applied: [] } },
        }),
      ]),
    (ticket) =>
      delivery([
        JSON.stringify({
          ticket,
          status: "ready",
          reply: { ...reply, boot: "next", result: { kind: "replaced" } },
        }),
      ]),
  ];
  for (const fault of faults) {
    let submits = 0;
    let takes = 0;
    const c = createSharedController(
      peer(
        () => {
          submits++;
          return { output: JSON.stringify(reply) };
        },
        (...args) => {
          takes++;
          return fault(...args);
        }
      )
    );
    assert.deepEqual(await Effect.runPromise(c.game.turnSend({ ...call, expected })), {
      status: "indeterminate",
    });
    assert.equal(submits, 1);
    assert.equal(takes, 1);
  }
});

async function record<A>(read: Effect.Effect<A>, sampled?: boolean) {
  const spans: Tracer.Span[] = [];
  const tracer = Tracer.make({
    span(options) {
      const span = Tracer.nativeTracer.span(options);
      spans.push(span);
      return span;
    },
  });
  const parent = Tracer.externalSpan({ traceId: "1".repeat(32), spanId: "2".repeat(16), sampled });
  const effect = sampled === undefined ? read : Effect.withParentSpan(read, parent);
  const receipt = await Effect.runPromise(Effect.withTracer(effect, tracer));
  for (const span of spans) {
    assert.equal(span.status._tag, "Ended");
    assert.equal(span.traceId, parent.traceId);
    assert.equal(span.parent._tag, "Some");
    assert.equal(span.parent.value, span === spans[0] ? parent : spans[0]);
  }
  return { receipt, spans: spans.map((span) => [span.name, Object.fromEntries(span.attributes)]) };
}

test("only a sampled host trace gets child spans, without payload or repeated submission", async () => {
  const operation = "game.autoplayObserve";
  const evidence = {
    playerId: 0,
    turn: 41,
    isActive: false,
    turns: 10,
    isPaused: false,
    isPausedOrPending: false,
    observeAsPlayer: 0,
    returnAsPlayer: 0,
  };
  const value = { kind: "observed", evidence };
  for (const sampled of [undefined, false, true]) {
    let submissions = 0;
    let takes = 0;
    const c = createSharedController(
      peer(
        () => {
          submissions++;
          return { output: JSON.stringify({ ...reply, operation, result: value }) };
        },
        (ticket, ready) =>
          delivery([++takes === 1 ? JSON.stringify({ ticket, status: "pending" }) : ready])
      )
    );
    const { receipt, spans } = await record(c.game.autoplayObserve(call), sampled);
    assert.deepEqual(receipt, { status: "matched", ...call, value });
    assert.equal(submissions, 1);
    assert.equal(takes, 2);
    assert.deepEqual(
      spans,
      sampled
        ? [
            [
              "controller.exchange",
              { "controller.method": operation, "controller.outcome": "observed" },
            ],
            ["tuner.begin", { "tuner.outcome": "ticket" }],
            ["tuner.take", { "tuner.outcome": "pending" }],
            ["tuner.take", { "tuner.outcome": "ready" }],
          ]
        : []
    );
  }
});

test("only a correlated discovery refusal ends at begin with no target, take or retry", async () => {
  for (const [change, status] of [
    [{}, "unavailable"],
    [{ requestId: "other" }, "indeterminate"],
    [{ boot: "fabricated" }, "indeterminate"],
    [{ realm: "shell" }, "indeterminate"],
  ] as const) {
    let commands = 0;
    const controller = createSharedController({
      execute({ command }) {
        commands++;
        const prefix = "globalThis.Civ7ControllerV1.begin(";
        assert(command.startsWith(prefix));
        const { token, request } = JSON.parse(command.slice(prefix.length, -1));
        return delivery([
          JSON.stringify({
            token,
            operation: "instance.ping",
            realm: request.realm,
            requestId: request.requestId,
            status: "unavailable",
            ...change,
          }),
        ]);
      },
    });
    const { receipt, spans } = await record(controller.instance.ping({ requestId: "poll" }), true);
    assert.deepEqual(receipt, { status });
    assert.equal(commands, 1);
    assert.deepEqual(spans.slice(1), [
      [
        "tuner.begin",
        status === "unavailable"
          ? { "tuner.outcome": status }
          : { "tuner.outcome": "invalid", "tuner.rejection": "envelope" },
      ],
    ]);
    assert.deepEqual(await Effect.runPromise(controller.game.turnSend({ ...call, expected })), {
      status: "indeterminate",
    });
    assert.equal(commands, 2);
  }
});

test("trace distinguishes an unsent begin, lost completion and untrusted nested evidence", async () => {
  const failed = () => Effect.fail({ dispatchStatus: "not-dispatched", message: "private error" });
  const ping = { requestId: "private-id" };
  const answer = (result: unknown, collect?: Parameters<typeof peer>[1]) =>
    peer(
      () => ({
        output: JSON.stringify({ ...reply, ...ping, operation: "instance.ping", result }),
      }),
      collect
    );
  const ok = { kind: "observed", gameActive: true };
  for (const [connection, receiptStatus, outcome, begin, take, rejection] of [
    [{ execute: failed }, "unavailable", "unavailable", "not-dispatched", undefined],
    [
      { execute: () => delivery(["{}"]) },
      "indeterminate",
      "indeterminate",
      "invalid",
      undefined,
      "envelope",
    ],
    [answer(ok, failed), "indeterminate", "indeterminate", "ticket", "not-dispatched"],
    [
      answer(ok, () => delivery(['{"status":"missing"}'])),
      "indeterminate",
      "indeterminate",
      "ticket",
      "missing",
    ],
    [
      answer(ok, () => delivery(["{}"])),
      "indeterminate",
      "indeterminate",
      "ticket",
      "invalid",
      "envelope",
    ],
    [
      answer(ok, (_, ready) => delivery([ready], 4)),
      "indeterminate",
      "indeterminate",
      "ticket",
      "invalid",
      "invalid-context",
    ],
    [
      answer(ok, (_, ready) =>
        Effect.succeed({
          connectionEpoch: 3,
          state: { name: "App UI", id: "other" },
          output: [ready],
        })
      ),
      "indeterminate",
      "indeterminate",
      "ticket",
      "invalid",
      "state-changed",
    ],
    [answer({ private: "invalid reply" }), "indeterminate", "indeterminate", "ticket", "ready"],
    [answer({ kind: "unavailable" }), "matched", "unavailable", "ticket", "ready"],
    [answer(ok), "matched", "observed", "ticket", "ready"],
  ] as const) {
    const { receipt, spans } = await record(
      createSharedController(connection).instance.ping(ping),
      true
    );
    assert.equal(receipt.status, receiptStatus);
    assert.deepEqual(spans, [
      [
        "controller.exchange",
        { "controller.method": "instance.ping", "controller.outcome": outcome },
      ],
      [
        "tuner.begin",
        {
          "tuner.outcome": begin,
          ...(begin === "invalid" ? { "tuner.rejection": rejection } : {}),
        },
      ],
      ...(take
        ? [
            [
              "tuner.take",
              {
                "tuner.outcome": take,
                ...(take === "invalid" ? { "tuner.rejection": rejection } : {}),
              },
            ],
          ]
        : []),
    ]);
  }
});

test("matched game refusals distinguish unavailable evidence from denied actions", async () => {
  const operation = "game.autoplayObserve";
  for (const [reason, outcome] of [
    ["blocked", "refused"],
    ["changed", "refused"],
    ["unavailable", "unavailable"],
  ]) {
    const value = { kind: "refused", reason };
    const c = createSharedController(
      peer(() => ({ output: JSON.stringify({ ...reply, operation, result: value }) }))
    );
    const { receipt, spans } = await record(c.game.autoplayObserve(call), true);
    assert.deepEqual(receipt, { status: "matched", ...call, value });
    assert.deepEqual(spans[0], [
      "controller.exchange",
      { "controller.method": operation, "controller.outcome": outcome },
    ]);
  }
});

test("a verified replacement refuses the traced read without targeting the new boot", async () => {
  const operation = "game.autoplayObserve";
  const boot = "private-new-boot";
  const c = createSharedController(
    peer(() => ({
      boot,
      output: JSON.stringify({ ...reply, operation, boot, result: { kind: "replaced" } }),
    }))
  );
  const { receipt, spans } = await record(c.game.autoplayObserve(call), true);
  assert.deepEqual(receipt, { status: "refused" });
  assert.deepEqual(spans, [
    ["controller.exchange", { "controller.method": operation, "controller.outcome": "refused" }],
    ["tuner.begin", { "tuner.outcome": "ticket" }],
    ["tuner.take", { "tuner.outcome": "ready" }],
  ]);
});

test("module observation snapshots the shell and requested IDs and rejects substitution", async () => {
  const shell = { ...target, realm: "shell" } as const;
  const input = { requestId: "modules", target: { ...shell }, moduleIds: ["draft"] };
  const header = {
    version: 1,
    realm: "shell",
    requestId: input.requestId,
    operation: "shell.moduleStatus",
  };
  const row = {
    moduleId: "draft",
    configuredCount: 1,
    installedCount: 1,
    enabledCount: 1,
    activeCount: 0,
  };
  const observed = { kind: "observed", evidence: [row] };
  let boot: string = shell.boot;
  let result: unknown = observed;
  let submissions = 0;
  const controller = createSharedController(
    peer((request, execution) => {
      submissions++;
      assert.equal(execution.expectedConnectionEpoch, shell.epoch);
      assert.deepEqual(request, {
        ...header,
        expectedBoot: shell.boot,
        input: { moduleIds: ["draft"] },
      });
      return { boot, output: JSON.stringify({ ...header, boot, result }) };
    })
  );
  const read = controller.shell.moduleStatus(input);
  input.moduleIds[0] = "other";
  input.target.epoch++;
  assert.deepEqual(await Effect.runPromise(read), {
    status: "matched",
    target: shell,
    requestId: input.requestId,
    value: observed,
  });
  result = { ...observed, evidence: [{ ...row, moduleId: "other" }] };
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
  boot = "second";
  result = { kind: "replaced" };
  assert.deepEqual(await Effect.runPromise(read), { status: "refused" });
  assert.deepEqual(
    await Effect.runPromise(controller.shell.moduleStatus({ ...call, moduleIds: ["draft"] })),
    { status: "refused" }
  );
  assert.equal(submissions, 3);
});

test("shell selection snapshots the shell target and never retargets or substitutes counts", async () => {
  const shell = { ...target, realm: "shell" } as const;
  const input = { requestId: "selection", target: { ...shell, boot: "first" } };
  const header = {
    version: 1,
    requestId: input.requestId,
    realm: "shell",
    operation: "shell.mapSelection",
  };
  const evidence = { mapScript: "{module}/maps/Map.js", rowCount: 5, matchingRowCount: 1 };
  const observed = { kind: "observed", evidence };
  let boot: string = shell.boot;
  let result: unknown = observed;
  let submissions = 0;
  const controller = createSharedController(
    peer((request, execution) => {
      submissions++;
      assert.equal(execution.expectedConnectionEpoch, shell.epoch);
      assert.deepEqual(request, { ...header, expectedBoot: shell.boot, input: {} });
      return { boot, output: JSON.stringify({ ...header, boot, result }) };
    })
  );
  const read = controller.shell.mapSelection(input);
  input.target.boot = "other";
  assert.deepEqual(await Effect.runPromise(read), {
    status: "matched",
    requestId: input.requestId,
    target: shell,
    value: observed,
  });
  result = { kind: "observed", evidence: { ...evidence, matchingRowCount: 6 } };
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
  result = observed;
  boot = "new";
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
  result = { kind: "replaced" };
  assert.deepEqual(await Effect.runPromise(read), { status: "refused" });
  assert.deepEqual(await Effect.runPromise(controller.shell.mapSelection(call)), {
    status: "refused",
  });
  assert.equal(submissions, 4);
});

test("eligibility pins the desired file separately from an observed selection", async () => {
  const shell = { ...target, realm: "shell" } as const;
  const desiredScript = "{civ7-controller}/maps/studio-run.js";
  const input = { requestId: "eligibility", target: { ...shell }, desiredScript };
  const header = {
    version: 1,
    realm: "shell",
    operation: "shell.mapEligibility",
    requestId: input.requestId,
  };
  const evidence = {
    selectedScript: "catalog",
    desiredScript,
    rowCount: 21,
    matchingRowCount: 2,
    standardRowCount: 1,
    matchingChoiceCount: 1,
    eligibleChoiceCount: 1,
  };
  const observed = { kind: "observed", evidence };
  let result: unknown = observed;
  let submissions = 0;
  const controller = createSharedController(
    peer((request, execution) => {
      submissions++;
      assert.equal(execution.expectedConnectionEpoch, shell.epoch);
      assert.deepEqual(request, { ...header, expectedBoot: shell.boot, input: { desiredScript } });
      return { output: JSON.stringify({ ...header, boot: shell.boot, result }) };
    })
  );
  const read = controller.shell.mapEligibility(input);
  input.desiredScript = "changed";
  input.target.epoch++;
  assert.deepEqual(await Effect.runPromise(read), {
    status: "matched",
    requestId: input.requestId,
    target: shell,
    value: observed,
  });
  result = { kind: "observed", evidence: { ...evidence, desiredScript: "catalog" } };
  assert.deepEqual(await Effect.runPromise(read), { status: "indeterminate" });
  result = { kind: "refused", reason: "unavailable" };
  assert.deepEqual(await Effect.runPromise(read), {
    status: "matched",
    requestId: input.requestId,
    target: shell,
    value: result,
  });
  for (const invalid of [
    { ...call, desiredScript },
    { ...input, desiredScript: " " },
  ])
    assert.deepEqual(await Effect.runPromise(controller.shell.mapEligibility(invalid)), {
      status: "refused",
    });
  assert.equal(submissions, 3);
});

test("only shared shell can request exit and lost collection never resubmits it", async () => {
  const input = { ...call, target: { ...target, realm: "shell" as const } };
  const operation = "shell.exitToDesktop";
  const result = { kind: "dispatched" };
  for (const lost of [false, true]) {
    let submissions = 0;
    const connection = peer(
      (request, execution) => {
        submissions++;
        assert.equal(execution.expectedConnectionEpoch, input.target.epoch);
        assert.deepEqual(request, {
          version: 1,
          operation,
          realm: "shell",
          expectedBoot: target.boot,
          requestId: call.requestId,
          input: {},
        });
        return { output: JSON.stringify({ ...reply, operation, realm: "shell", result }) };
      },
      lost ? () => Effect.fail({ dispatchStatus: "not-dispatched" }) : undefined
    );
    assert.equal("exitToDesktop" in createController(connection).shell, false);
    const { exitToDesktop } = createSharedController(connection).shell;
    const extra = { ...input, force: true };
    for (const invalid of [call, extra])
      assert.deepEqual(await Effect.runPromise(exitToDesktop(invalid)), { status: "refused" });
    assert.equal(submissions, 0);
    assert.deepEqual(
      await Effect.runPromise(exitToDesktop(input)),
      lost ? { status: "indeterminate" } : { status: "matched", ...input, value: result }
    );
    assert.equal(submissions, 1);
  }
});

test("independent session reads use only the pinned realm and an empty request", async () => {
  for (const realm of ["shell", "game"] as const) {
    const input = { ...call, target: { ...target, realm } };
    const operation = realm + ".sessionObserve";
    const result = { kind: "observed", evidence: { inLoading: true } };
    let submissions = 0;
    const c = createController(
      peer((request, execution) => {
        submissions++;
        assert.equal(execution.expectedConnectionEpoch, target.epoch);
        assert.deepEqual(request, {
          version: 1,
          operation,
          realm,
          requestId: call.requestId,
          expectedBoot: target.boot,
          input: {},
        });
        return { output: JSON.stringify({ ...reply, operation, realm, result }) };
      })
    );
    const observe = (reader: typeof realm) =>
      reader === "shell"
        ? Effect.runPromise(c.shell.sessionObserve(input))
        : Effect.runPromise(c.game.sessionObserve(input));
    assert.equal((await observe(realm === "game" ? "shell" : "game")).status, "refused");
    assert.deepEqual(await observe(realm), {
      status: "matched",
      ...input,
      value: result,
    });
    assert.equal(submissions, 1);
  }
});

function readyShell() {
  const setup: StudioSetup = {
    mapScript: "{civ7-controller}/maps/studio-run.js",
    mapSize: "MAPSIZE_STANDARD",
    mapSeed: -456,
    gameSeed: 789,
    playerCount: 6,
    gameOptions: {},
    mapOptions: {},
    playerOptions: [],
  };
  const ready = {
    mapScript: setup.mapScript,
    mapSize: setup.mapSize,
    mapSeed: setup.mapSeed,
    gameSeed: setup.gameSeed,
    revision: 7,
    playerCount: 6,
    defaultPlayers: 8,
    human: true,
    step: "ready" as const,
  };
  return { setup, ready };
}

test("a ready shell envelope preserves partial setup and uncertain or negative host returns", async () => {
  const { setup, ready } = readyShell();
  const input = { ...call, target: { ...target, realm: "shell" as const }, setup };
  for (const [result, outcome] of [
    [{ kind: "partial", setupWrites: "possible" }, "partial-possible"],
    [{ kind: "partial", setupWrites: "observed" }, "partial-observed"],
    [{ kind: "unknown" }, "unknown"],
    [{ kind: "unknown", returned: "void" }, "unknown-void"],
    [{ kind: "returned", accepted: false }, "returned-false"],
    [{ kind: "refused", reason: "unavailable" }, "unavailable"],
  ] as const) {
    const { shell } = createSharedController(
      peer(({ operation }) => ({
        output: JSON.stringify({ ...reply, operation, realm: "shell", result }),
      }))
    );
    const apply = result.kind === "partial";
    const { receipt, spans } = apply
      ? await record(
          shell.setupApply({ ...input, expected: { ...ready, step: "human", human: false } }),
          true
        )
      : await record(shell.hostStart({ ...input, expected: ready }), true);
    assert.equal(receipt.status, "matched");
    assert.deepEqual(spans, [
      [
        "controller.exchange",
        {
          "controller.method": apply ? "shell.setupApply" : "shell.hostStart",
          "controller.outcome": outcome,
        },
      ],
      ["tuner.begin", { "tuner.outcome": "ticket" }],
      ["tuner.take", { "tuner.outcome": "ready" }],
    ]);
  }
});

test("Host checks the collecting App UI state before parsing malformed output", async () => {
  const { setup, ready: expected } = readyShell();
  const input = { ...call, target: { ...target, realm: "shell" as const }, setup, expected };
  for (const [stateId, rejection] of [
    ["original", "non-json"],
    ["replacement", "state-changed"],
  ] as const) {
    let submissions = 0;
    let takes = 0;
    const connection = peer(
      () => {
        submissions++;
        return { output: "{}" };
      },
      () => {
        takes++;
        return delivery(["private malformed output"]);
      }
    );
    const controller = createSharedController({
      execute(execution) {
        return Effect.map(connection.execute(execution), (response) => ({
          ...response,
          state: { ...response.state, id: takes ? stateId : "original" },
        }));
      },
    });
    const { receipt, spans } = await record(controller.shell.hostStart(input), true);
    assert.deepEqual(receipt, { status: "indeterminate" });
    assert.deepEqual(spans, [
      [
        "controller.exchange",
        { "controller.method": "shell.hostStart", "controller.outcome": "indeterminate" },
      ],
      ["tuner.begin", { "tuner.outcome": "ticket" }],
      ["tuner.take", { "tuner.outcome": "invalid", "tuner.rejection": rejection }],
    ]);
    assert.equal(submissions, 1);
    assert.equal(takes, 1);
  }
});

test("only the shared shell snapshots a ready start and never resubmits a lost collection", async () => {
  const { setup, ready: expected } = readyShell();
  const shell = { ...target, realm: "shell" } as const;
  const input = { target: { ...shell }, requestId: "start", setup, expected };
  const original = structuredClone({ setup, expected });
  let submissions = 0;
  const connection = peer(
    (request, execution) => {
      submissions++;
      assert.equal(execution.expectedConnectionEpoch, shell.epoch);
      assert.deepEqual(request, {
        version: 1,
        realm: "shell",
        expectedBoot: shell.boot,
        requestId: "start",
        operation: "shell.hostStart",
        input: original,
      });
      return { output: "{}" };
    },
    () => delivery([])
  );
  const shared = createSharedController(connection);
  assert.equal("hostStart" in createController(connection).shell, false);
  const pending = shared.shell.hostStart(input);
  input.target.epoch++;
  expected.revision++;
  setup.playerCount = 5;
  assert.deepEqual(await Effect.runPromise(pending), { status: "indeterminate" });
  assert.deepEqual(await Effect.runPromise(shared.shell.hostStart(input)), { status: "refused" });
  assert.deepEqual(
    await Effect.runPromise(shared.shell.hostStart({ ...input, ...original, target })),
    { status: "refused" }
  );
  assert.equal(submissions, 1);
});

test("Begin binds a waiting observation and never resubmits a lost notification", async () => {
  const evidence = {
    playerId: 0,
    observerId: 0,
    turn: 3,
    mapScript: "ordinary.js",
    loadingState: "WaitingForUIReady" as const,
  };
  const operations: unknown[] = [];
  const c = createSharedController(
    peer(
      (request, execution) => {
        assert.equal(execution.expectedConnectionEpoch, target.epoch);
        assert.equal(request.expectedBoot, target.boot);
        const { operation } = request;
        operations.push(operation);
        const read = operation === "game.beginObserve";
        assert.deepEqual(request.input, read ? {} : { expected: evidence });
        const result = read ? { kind: "observed", evidence } : { kind: "dispatched" };
        return { output: JSON.stringify({ ...reply, operation, result }) };
      },
      (ticket, ready) =>
        ticket.operation === "game.beginSend"
          ? Effect.fail({ dispatchStatus: "not-dispatched" })
          : delivery([ready])
    )
  );
  assert.deepEqual(await Effect.runPromise(c.game.beginObserve(call)), {
    status: "matched",
    ...call,
    value: { kind: "observed", evidence },
  });
  const expected = structuredClone(evidence);
  const send = c.game.beginSend({ ...call, expected });
  expected.turn++;
  assert.deepEqual(await Effect.runPromise(send), { status: "indeterminate" });
  assert.deepEqual(operations, ["game.beginObserve", "game.beginSend"]);
});

test("Return to menu pins progress and never replays after a lost reply", async () => {
  const evidence = {
    playerId: 0,
    observerId: 0,
    turn: 3,
    loadingState: "GameStarted" as const,
  };
  const operations: unknown[] = [];
  const c = createSharedController(
    peer(
      (request, execution) => {
        assert.equal(execution.expectedConnectionEpoch, target.epoch);
        assert.equal(request.expectedBoot, target.boot);
        const { operation } = request;
        operations.push(operation);
        const read = operation === "game.returnToMenuObserve";
        assert.deepEqual(request.input, read ? {} : { expected: evidence });
        const result = read ? { kind: "observed", evidence } : { kind: "dispatched" };
        return { output: JSON.stringify({ ...reply, operation, result }) };
      },
      (ticket, ready) =>
        ticket.operation === "game.returnToMenuSend"
          ? Effect.fail({ dispatchStatus: "not-dispatched" })
          : delivery([ready])
    )
  );
  assert.deepEqual(await Effect.runPromise(c.game.returnToMenuObserve(call)), {
    status: "matched",
    ...call,
    value: { kind: "observed", evidence },
  });
  const expected = structuredClone(evidence);
  const send = c.game.returnToMenuSend({ ...call, expected });
  expected.turn++;
  assert.deepEqual(await Effect.runPromise(send), { status: "indeterminate" });
  assert.deepEqual(operations, ["game.returnToMenuObserve", "game.returnToMenuSend"]);
});

test("sampled launch exchanges separate native uncertainty from an invalid reply or refusal", async () => {
  const waiting = {
    playerId: 0,
    observerId: 0,
    turn: 1,
    mapScript: "ordinary.js",
    loadingState: "WaitingForUIReady" as const,
  };
  const started = {
    ...waiting,
    loadingState: "GameStarted" as const,
    previousAgeCount: 0,
    isSavedGame: false,
    isNetworkMultiplayer: false,
    isHotseat: false,
    isMultiplayer: false,
  };
  const setup = {
    modId: "example",
    mapScript: "{example}/maps/ordinary.js",
    mapSize: "MAPSIZE_LARGE",
    mapSeed: -1,
    gameSeed: -2,
  };
  const { modId: _modId, ...settings } = setup;
  const ready = {
    ...settings,
    revision: 2,
    playerCount: 10,
    defaultPlayers: 10,
    human: true,
    step: "ready" as const,
  };
  const named = { ...call, target: { ...target, realm: "shell" as const }, setup };
  let result: unknown;
  const submitted: unknown[] = [];
  const { shell, game } = createSharedController(
    peer(({ operation, realm }) => {
      submitted.push(operation);
      return { output: JSON.stringify({ ...reply, operation, realm, result }) };
    })
  );
  const apply = shell.namedApply({
    ...named,
    expected: { ...ready, human: false, step: "human" },
  });
  const host = shell.namedHost({ ...named, expected: ready });
  const begin = game.beginSend({ ...call, expected: waiting });
  const restart = game.restartSend({ ...call, expected: started });
  const menu = { playerId: 0, observerId: 0, turn: 1, loadingState: "GameStarted" as const };
  const leave = game.returnToMenuSend({ ...call, expected: menu });
  const cases = [
    [
      "shell.namedInspect",
      shell.namedInspect(named),
      { kind: "observed", evidence: ready },
      "observed",
    ],
    ["shell.namedApply", apply, { kind: "partial", setupWrites: "possible" }, "partial-possible"],
    ["shell.namedHost", host, { kind: "unknown" }, "unknown"],
    ["shell.namedHost", host, { kind: "unknown", returned: "void" }, "unknown-void"],
    ["shell.namedHost", host, { kind: "unknown", returned: true }, "indeterminate"],
    ["shell.namedHost", host, { kind: "returned", accepted: false }, "returned-false"],
    [
      "game.beginObserve",
      game.beginObserve(call),
      { kind: "observed", evidence: waiting },
      "observed",
    ],
    ["game.beginSend", begin, { kind: "dispatched" }, "dispatched"],
    ["game.beginSend", begin, { kind: "dispatched", returned: true }, "dispatched-true"],
    ["game.beginSend", begin, { kind: "dispatched", returned: false }, "indeterminate"],
    ["game.beginSend", begin, { kind: "indeterminate" }, "native-indeterminate"],
    ["game.beginSend", begin, { kind: "refused", reason: "blocked" }, "refused"],
    [
      "game.restartObserve",
      game.restartObserve({ ...call, expectedPlayerId: 0 }),
      { kind: "observed", evidence: started },
      "observed",
    ],
    ["game.restartSend", restart, { kind: "indeterminate" }, "native-indeterminate"],
    ["game.restartSend", restart, { kind: "dispatched" }, "dispatched"],
    ["game.restartSend", restart, { kind: "dispatched", returned: true }, "dispatched-true"],
    ["game.restartSend", restart, { kind: "dispatched", returned: 1 }, "indeterminate"],
    ["game.restartSend", restart, { kind: "invalid" }, "indeterminate"],
    [
      "game.returnToMenuObserve",
      game.returnToMenuObserve(call),
      { kind: "observed", evidence: menu },
      "observed",
    ],
    ["game.returnToMenuSend", leave, { kind: "dispatched" }, "dispatched"],
    ["game.returnToMenuSend", leave, { kind: "indeterminate" }, "native-indeterminate"],
    ["game.returnToMenuSend", leave, { kind: "arrived" }, "indeterminate"],
  ] as const;
  for (const [method, action, value, outcome] of cases) {
    result = value;
    const { receipt, spans } = await record<unknown>(action, true);
    assert.deepEqual(
      receipt,
      outcome === "indeterminate"
        ? { status: "indeterminate" }
        : {
            status: "matched",
            requestId: call.requestId,
            target: method.startsWith("shell.") ? named.target : target,
            value,
          }
    );
    assert.deepEqual(spans, [
      ["controller.exchange", { "controller.method": method, "controller.outcome": outcome }],
      ["tuner.begin", { "tuner.outcome": "ticket" }],
      ["tuner.take", { "tuner.outcome": "ready" }],
    ]);
  }
  assert.deepEqual(
    submitted,
    cases.map(([method]) => method)
  );
  result = { kind: "dispatched" };
  assert.deepEqual((await record(begin, false)).spans, []);
  assert.deepEqual((await record(restart)).spans, []);
});
