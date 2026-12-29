import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { type Connection, createController, createSharedController } from "@civ7/controller-link";
import { Effect } from "effect";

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
  const writes = ["turnSend", "autoplayConfigure", "autoplayStart", "autoplayStop"] as const;
  for (const method of writes) {
    assert.equal(method in independent.game, false, method);
    assert.equal(typeof shared.game[method], "function", method);
  }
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
