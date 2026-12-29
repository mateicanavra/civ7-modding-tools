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
  const controller = createController({
    execute: ({ command, expectedConnectionEpoch }) => {
      assert.equal(expectedConnectionEpoch, target.epoch);
      const prefix = "globalThis.Civ7ControllerV1(";
      const suffix = ").then(JSON.stringify)";
      assert(command.startsWith(prefix) && command.endsWith(suffix));
      assert.deepEqual(JSON.parse(command.slice(prefix.length, -suffix.length)), {
        version: 1,
        realm: "game",
        requestId: call.requestId,
        expectedBoot: target.boot,
        operation,
        input,
      });
      return delivery([output], epoch);
    },
  });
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
  const controller = createController({
    execute: ({ command, expectedConnectionEpoch }) => {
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
      const prefix = "globalThis.Civ7ControllerV1(";
      const suffix = ").then(JSON.stringify)";
      assert(command.startsWith(prefix) && command.endsWith(suffix));
      assert.deepEqual(JSON.parse(command.slice(prefix.length, -suffix.length)), request);
      const result = boot === target.boot ? value : { kind: "replaced" };
      return delivery(
        [JSON.stringify({ ...reply, operation: request.operation, boot, result })],
        epoch
      );
    },
  });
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
  const controller = createController({
    execute: ({ command, expectedConnectionEpoch }) => {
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
      const prefix = "globalThis.Civ7ControllerV1(";
      const suffix = ").then(JSON.stringify)";
      assert(command.startsWith(prefix) && command.endsWith(suffix));
      assert.deepEqual(JSON.parse(command.slice(prefix.length, -suffix.length)), request);
      return delivery([JSON.stringify({ ...reply, operation, result })], epoch);
    },
  });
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
  const c = createSharedController({
    execute: (request) =>
      Effect.promise(async () => {
        calls.push(request);
        const answer: string = await runInNewContext(request.command, {
          Civ7ControllerV1: async (raw: unknown) => {
            const value = JSON.parse(JSON.stringify(raw));
            if (value.operation === "instance.ping") {
              assert.equal(value.discover, true);
              return {
                ...reply,
                operation: value.operation,
                requestId: value.requestId,
                result: { kind: "observed", gameActive: true },
              };
            }
            assert.equal(value.expectedBoot, target.boot);
            assert.deepEqual(value.input, { expected });
            return reply;
          },
        });
        return { output: [answer], connectionEpoch: target.epoch, state: { name: "App UI" } };
      }),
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
  const c = createSharedController({
    execute: () =>
      delivery([JSON.stringify({ ...reply, boot: "next", result: { kind: "replaced" } })]),
  });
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
  const controller = createSharedController({
    execute: ({ command, expectedConnectionEpoch }) => {
      assert.equal(expectedConnectionEpoch, 3);
      const input = JSON.parse(
        command.slice("globalThis.Civ7ControllerV1(".length, -").then(JSON.stringify)".length)
      );
      assert.equal(input.expectedBoot, "first");
      assert.equal(input.input.expected.turn, 41);
      return delivery([JSON.stringify(reply)]);
    },
  });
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
