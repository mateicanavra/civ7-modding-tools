import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseBegin,
  parseCompletion,
  parseGameReply,
  parseGameRequest,
  parseReply,
  parseRequest,
  parseShellReply,
  parseShellRequest,
  parseSubmission,
  parseTicket,
} from "@civ7/controller-wire";

const header = { version: 1, realm: "game", requestId: "r" };
const ping = { ...header, operation: "instance.ping" };
const target = { ...ping, expectedBoot: "A" };
const answer = { ...ping, boot: "A", result: { kind: "observed", gameActive: false } };
const before = {
  playerId: 0,
  turn: 41,
  isActive: false,
  turns: 20,
  isPaused: false,
  isPausedOrPending: false,
  observeAsPlayer: 0,
  returnAsPlayer: 0,
};
const write = {
  ...header,
  operation: "game.autoplayStart",
  expectedBoot: "A",
  input: { expected: before, options: { turns: 1, pause: false } },
};
const calls = [
  { field: "turns", value: 1 },
  { field: "pause", value: false },
  { field: "active", value: true },
];
const sent = { kind: "dispatched", before, applied: calls, preActivation: { ...before, turns: 1 } };
const reply = { ...header, operation: write.operation, boot: "A", result: sent };

test("Restart carries only the verified viewer and current game conditions, never setup options", () => {
  const evidence = {
    playerId: 1,
    observerId: 1,
    turn: 3,
    mapScript: "ordinary.js",
    loadingState: "GameStarted",
    previousAgeCount: 0,
    isSavedGame: false,
    isNetworkMultiplayer: false,
    isHotseat: false,
    isMultiplayer: false,
  };
  const read = {
    ...header,
    expectedBoot: "A",
    operation: "game.restartObserve",
    input: { expectedPlayerId: 1 },
  };
  const observed = {
    ...header,
    boot: "A",
    operation: read.operation,
    result: { kind: "observed", evidence },
  };
  assert.deepEqual(parseGameReply(read, observed), observed);
  assert.throws(() => parseGameReply({ ...read, input: { expectedPlayerId: 0 } }, observed));
  const send = { ...read, operation: "game.restartSend", input: { expected: evidence } };
  for (const result of [
    { kind: "dispatched" },
    { kind: "dispatched", returned: true },
    { kind: "indeterminate" },
  ]) {
    const reply = { ...header, boot: "A", operation: send.operation, result };
    assert.deepEqual(parseGameReply(send, reply), reply);
    assert.throws(() => parseGameReply(send, { ...reply, boot: "B" }));
    assert.throws(() => parseGameReply(send, { ...reply, result: { ...result, launched: true } }));
  }
  for (const extra of [{ mapSeed: 0 }, { gameSeed: 1 }, { begin: true }, { options: {} }]) {
    assert.throws(() => parseGameRequest({ ...send, input: { ...send.input, ...extra } }));
    assert.throws(() => parseGameRequest({ ...read, input: { ...read.input, ...extra } }));
  }
  for (const change of [
    { observerId: 2 },
    { mapScript: " " },
    { loadingState: "WaitingToStart" },
    { previousAgeCount: -1 },
    { isSavedGame: undefined },
    { mapSeed: 0 },
  ])
    assert.throws(() =>
      parseGameRequest({ ...send, input: { expected: { ...evidence, ...change } } })
    );
});

test("map summary requires the requested player and a complete signed configuration pair", () => {
  const operation = "game.mapSummary";
  const input = { expectedPlayerId: 3 };
  const request = { ...header, expectedBoot: "A", operation, input };
  const evidence = {
    playerId: 3,
    observerId: 3,
    turn: 0,
    mapSize: { width: 12, height: 5 },
    mapScript: "{maps}/maps/large.js",
    loadingState: "GameStarted",
    mapSeed: -2147483648,
    gameSeed: 2147483647,
  };
  const observe = (change: object, boot = "A") =>
    parseGameReply(request, {
      ...header,
      operation,
      boot,
      result: { kind: "observed", evidence: { ...evidence, ...change } },
    });
  assert.deepEqual(observe({}).result, { kind: "observed", evidence });
  assert.throws(() => observe({}, "B"));
  // A matching boot and both seeds from an older mod cannot establish readiness.
  const { playerId, observerId, turn, mapSize, mapSeed, gameSeed } = evidence;
  assert.throws(() =>
    parseGameReply(request, {
      ...header,
      operation,
      boot: "A",
      result: {
        kind: "observed",
        evidence: { playerId, observerId, turn, mapSize, mapSeed, gameSeed },
      },
    })
  );
  for (const change of [
    { playerId: 2, observerId: 2 },
    { observerId: 2 },
    { mapScript: undefined },
    { mapScript: "   " },
    { mapScript: "maps/map.js\n" },
    { loadingState: undefined },
    { loadingState: 8 },
    { loadingState: "WaitingForVisualization" },
    { mapSeed: undefined },
    { gameSeed: null },
    { mapSeed: -2147483649 },
    { gameSeed: 2147483648 },
    { mapSeed: "0" },
    { gameSeed: 0.5 },
    { mapSize: { width: 0, height: 5 } },
    { turn: -1 },
    { script: "unknown" },
  ])
    assert.throws(() => observe(change));
  for (const invalid of [{}, { expectedPlayerId: -1 }, { ...input, mapSeed: 1 }])
    assert.throws(() => parseGameRequest({ ...request, input: invalid }));
});

test("grid replies cover the exact rectangle in order and withhold all nonvisible facts", () => {
  const operation = "game.mapGrid";
  const bounds = { x: 5, y: 3, width: 2, height: 2 };
  const input = { expectedPlayerId: 0, bounds };
  const request = { ...header, expectedBoot: "A", operation, input };
  const visible = {
    x: 5,
    y: 3,
    visibility: "visible",
    terrainType: "TERRAIN_COAST",
    biomeType: "BIOME_MARINE",
  };
  const revealed = { x: 6, y: 3, visibility: "revealed" };
  const hidden = { x: 5, y: 4, visibility: "hidden" };
  const last = { ...visible, x: 6, y: 4 };
  const plots = [visible, revealed, hidden, last];
  const evidence = {
    playerId: 0,
    observerId: 0,
    turn: 41,
    mapSize: { width: 7, height: 5 },
    bounds,
    plots,
  };
  const observe = (change: object) =>
    parseGameReply(request, {
      ...header,
      operation,
      boot: "A",
      result: { kind: "observed", evidence: { ...evidence, ...change } },
    });
  assert.deepEqual(observe({}).result, { kind: "observed", evidence });
  for (const change of [
    { observerId: 1 },
    { playerId: 1 },
    { bounds: { ...bounds, x: 4 } },
    { mapSize: { width: 6, height: 5 } },
    { counts: {} },
    { plots: plots.slice(0, -1) },
    { plots: [...plots, last] },
    { plots: [visible, hidden, revealed, last] },
    { plots: [visible, revealed, hidden, hidden] },
    { plots: [visible, { ...revealed, terrainType: "TERRAIN_FLAT" }, hidden, last] },
    { plots: [visible, revealed, { ...hidden, biomeType: "BIOME_PLAINS" }, last] },
    ...[
      { visibility: "hidden" },
      { visibility: "unknown" },
      { terrainType: "" },
      { terrainType: "BIOME_TUNDRA" },
      { biomeType: null },
      { biomeType: "BIOME_" + "A".repeat(123) },
      { debug: "secret" },
    ].map((change) => ({ plots: [{ ...visible, ...change }, revealed, hidden, last] })),
  ])
    assert.throws(() => observe(change));
  for (const bad of [
    { ...input, includeHidden: true },
    { ...input, fields: ["terrain"] },
    { ...input, bounds: { ...bounds, width: 257 } },
    { ...input, bounds: { ...bounds, x: 2147483646 } },
  ])
    assert.throws(() => parseGameRequest({ ...request, input: bad }));
});

test("paths bind the full component, viewer, geometry and both endpoints", () => {
  const operation = "game.unitPath";
  const unitId = { owner: 0, id: 7, type: 26 };
  const origin = { x: 8, y: 4 };
  const middle = { x: 0, y: 4 };
  const destination = { x: 1, y: 4 };
  const input = { expectedPlayerId: 0, unitId, destination };
  const request = { ...header, expectedBoot: "A", operation, input };
  const evidence = {
    playerId: 0,
    observerId: 0,
    turn: 41,
    mapSize: { width: 9, height: 6 },
    unitId,
    origin,
    destination,
    plots: [origin, middle, destination],
  };
  const observe = (value: unknown) =>
    parseGameReply(request, {
      ...header,
      boot: "A",
      operation,
      result: { kind: "observed", evidence: value },
    });
  assert.deepEqual(observe(evidence).result, { kind: "observed", evidence });
  for (const change of [
    { unitId: { owner: 0, id: 7 } },
    { unitId: { ...unitId, type: -1 } },
    { expectedPlayerId: 1 },
    { destination: { x: 2147483647, y: 4 } },
    { destination: { x: 1.5, y: 4 } },
    { origin },
  ])
    assert.throws(() => parseGameRequest({ ...request, input: { ...input, ...change } }));
  for (const change of [
    { observerId: 1 },
    { playerId: 1 },
    { unitId: { ...unitId, type: 2 } },
    { unitId: { ...unitId, id: 0 } },
    { unitId: { ...unitId, owner: 1 } },
    { mapSize: { width: 8, height: 6 } },
    { origin: middle },
    { destination: middle, plots: [origin, middle] },
    { plots: [origin] },
    { plots: [middle, destination] },
    { plots: [origin, middle] },
    { plots: [origin, middle, middle, destination] },
    { plots: [origin, { x: 9, y: 4 }, destination] },
    { turns: [0, 1, 1] },
  ])
    assert.throws(() => observe({ ...evidence, ...change }));
  for (const length of [512, 513]) {
    const plots = Array.from({ length }, (_, x) => ({ x, y: 4 }));
    const last = plots[length - 1];
    const path = {
      ...evidence,
      origin: plots[0],
      destination: last,
      plots,
      mapSize: { width: length, height: 6 },
    };
    const parse = () =>
      parseGameReply(
        { ...request, input: { ...input, destination: last } },
        {
          ...header,
          boot: "A",
          operation,
          result: { kind: "observed", evidence: path },
        }
      );
    if (length === 512) assert.doesNotThrow(parse);
    else assert.throws(parse);
  }
});

test("discovery is explicit and each reply belongs to one game request", () => {
  assert.deepEqual(parseReply(target, answer), answer);
  assert.deepEqual(parseReply({ ...ping, discover: true }, answer), answer);
  for (const invalid of [
    ping,
    { ...target, discover: true },
    { ...target, operation: "instance.reset" },
    { ...target, expectedBoot: "" },
    { ...target, epoch: 12 },
  ]) {
    assert.throws(() => parseRequest(invalid));
  }
  for (const invalid of [
    { ...answer, requestId: "r2" },
    { ...answer, boot: "B" },
    { ...answer, realm: "shell" },
    { ...answer, version: 2 },
    { ...answer, private: true },
    ...[
      { kind: "replaced" },
      { kind: "unavailable", reason: "private" },
      { kind: "observed", gameActive: 0 },
      { kind: "shell" },
    ].map((result) => ({ ...answer, result })),
  ]) {
    assert.throws(() => parseReply(target, invalid));
  }
  const replaced = { ...answer, boot: "B", result: { kind: "replaced" } };
  assert.deepEqual(parseReply(target, replaced), replaced);
  assert.throws(() => parseReply({ ...ping, discover: true }, replaced));
});

test("visibility binds the complete rectangle and the viewer to one request", () => {
  const bounds = { x: 1, y: 2, width: 32, height: 16 };
  const input = { expectedPlayerId: 2, bounds };
  const operation = "game.mapVisibility";
  const request = { ...header, operation, expectedBoot: "A", input };
  const counts = { hidden: 500, revealed: 10, visible: 2 };
  const evidence = {
    playerId: 2,
    observerId: 2,
    turn: 0,
    mapSize: { width: 34, height: 18 },
    bounds,
    counts,
  };
  const answer = (sample: unknown) => ({
    ...header,
    operation,
    boot: "A",
    result: { kind: "observed", evidence: sample },
  });
  assert.deepEqual(parseGameReply(request, answer(evidence)), answer(evidence));
  for (const invalid of [
    { ...input, playerId: 2 },
    { ...input, includeHidden: true },
    { bounds },
    { ...input, expectedPlayerId: -1 },
    ...[
      { width: 513, height: 1 },
      { width: 27, height: 19 },
      { width: 0 },
      { x: -1 },
      { y: 1.5 },
      { y: 2147483647 },
    ].map((change) => ({ ...input, bounds: { ...bounds, ...change } })),
  ])
    assert.throws(() => parseGameRequest({ ...request, input: invalid }));
  for (const change of [
    { bounds: { ...bounds, x: 2 } },
    { mapSize: { width: 32, height: 18 } },
    { counts: { ...counts, hidden: 499 } },
    { counts: { ...counts, visible: -1, hidden: 503 } },
    { counts: { ...counts, hidden: 499.5, visible: 2.5 } },
    { playerId: 3, observerId: 3 },
    { observerId: 3 },
    { grid: [] },
  ])
    assert.throws(() => parseGameReply(request, answer({ ...evidence, ...change })));
});

test("activation requires the requested settings and all returned calls in order", () => {
  assert.deepEqual(parseGameReply(write, reply), reply);
  for (const invalid of [
    { ...reply, requestId: "late" },
    { ...reply, result: { kind: "dispatched", before, applied: calls } },
    { ...reply, result: { ...sent, preActivation: before } },
    { ...reply, result: { ...sent, preActivation: { ...before, turns: 1, isActive: true } } },
    {
      ...reply,
      result: { kind: "indeterminate", before, applied: calls.slice(0, 2), attempted: calls[2] },
    },
    { ...reply, operation: "game.autoplayStop" },
    { ...reply, boot: "B" },
    { ...reply, realm: "shell" },
    ...[
      { ...sent, before: { ...before, turn: 42 } },
      { ...sent, applied: calls.slice(1) },
      { ...sent, applied: [calls[1], calls[0], calls[2]] },
      { ...sent, applied: [{ field: "turns", value: 20 }, ...calls.slice(1)] },
      { ...sent, kind: "partial", observed: before, reason: "changed" },
      { ...sent, kind: "indeterminate", attempted: calls[2] },
      { kind: "refused", reason: "internal-stack" },
      { kind: "replaced" },
    ].map((result) => ({ ...reply, result })),
  ]) {
    assert.throws(() => parseGameReply(write, invalid));
  }
  for (const invalid of [
    { ...write, input: {} },
    { ...write, input: { ...write.input, options: { pause: 1 } } },
    { ...write, input: { ...write.input, options: { turns: 0 } } },
    { ...write, operation: "game.autoplayConfigure", input: { expected: before, options: {} } },
    { ...write, operation: "game.autoplayStart", method: "setActive" },
  ]) {
    assert.throws(() => parseGameRequest(invalid));
  }
  for (const result of [
    { kind: "partial", before, applied: [calls[0]], reason: "changed", observed: before },
    { kind: "partial", before, applied: [calls[0]], reason: "unavailable", observed: null },
    { kind: "indeterminate", before, applied: [calls[0]], attempted: calls[1] },
    { kind: "refused", reason: "changed" },
  ])
    assert.deepEqual(parseGameReply(write, { ...reply, result }).result, result);
});

test("turn evidence requires ordinary action controls and an exact target", () => {
  const request = { ...header, operation: "game.turnObserve", expectedBoot: "A", input: {} };
  const evidence = {
    playerId: 0,
    turn: 41,
    hasSentTurnComplete: false,
    canEndTurn: true,
    canUnreadyTurn: false,
    endTurnDisabled: false,
    autoplayActive: false,
  };
  const observed = {
    ...header,
    operation: request.operation,
    boot: "A",
    result: { kind: "observed", evidence },
  };
  assert.deepEqual(parseGameReply(request, observed), observed);
  for (const key of Object.keys(evidence)) {
    const partial = { ...evidence };
    Reflect.deleteProperty(partial, key);
    assert.throws(() =>
      parseGameReply(request, { ...observed, result: { kind: "observed", evidence: partial } })
    );
  }
  assert.throws(() =>
    parseGameReply(request, {
      ...observed,
      boot: "B",
      result: { kind: "observed", evidence: { ...evidence, turn: 42 } },
    })
  );
});

test("the reply must identify the requested own component", () => {
  const unitId = { owner: 0, id: 9, type: 1 };
  const request = {
    ...header,
    operation: "game.unitReady",
    expectedBoot: "A",
    input: { unitId, radius: 1 },
  };
  const evidence = {
    playerId: 0,
    turn: 41,
    truncated: true,
    unitId,
    unit: { typeName: null, location: null, damage: 0, movesRemaining: 2 },
    legalOperations: null,
    nearby: null,
    promotionReadiness: null,
  };
  const data = {
    ...header,
    operation: request.operation,
    boot: "A",
    result: { kind: "observed", evidence },
  };
  assert.deepEqual(parseGameReply(request, data), data);
  for (const change of [{ owner: 1 }, { id: 8 }, { type: 0 }]) {
    assert.throws(() =>
      parseGameReply(request, {
        ...data,
        result: { kind: "observed", evidence: { ...evidence, unitId: { ...unitId, ...change } } },
      })
    );
  }
  assert.throws(() => parseGameRequest({ ...request, input: { unitId, radius: 6 } }));
  assert.throws(() => parseGameRequest({ ...request, input: { unitId, target: "B" } }));
});

test("only discovery can return a correlated unavailable without a boot", () => {
  const token = crypto.randomUUID();
  const discovery = parseRequest({ ...ping, discover: true });
  const refusal = {
    token,
    requestId: "r",
    operation: "instance.ping",
    realm: "game",
    status: "unavailable",
  };
  assert.deepEqual(parseBegin(refusal, token, discovery), refusal);
  assert.throws(() => parseTicket(refusal, token, discovery));
  assert.throws(() => parseBegin(refusal, token, parseRequest(target)));
  assert.throws(() => parseBegin(refusal, token, parseGameRequest(write)));
  for (const change of [
    { token: crypto.randomUUID() },
    { realm: "shell" },
    { requestId: "other" },
    { operation: "game.autoplayStart" },
    { status: "pending" },
    { boot: "A" },
    { extra: 1 },
  ])
    assert.throws(() => parseBegin({ ...refusal, ...change }, token, discovery));
});

test("only a closed, correlated ticket can carry a pending or ready completion", () => {
  const token = crypto.randomUUID();
  const request = parseSubmission({ token, request: write }).request;
  const ticket = parseTicket(
    { token, realm: "game", operation: write.operation, requestId: "r", boot: "A" },
    token,
    request
  );
  for (const bad of [
    { token: "", request: write },
    { token, request: write, extra: 1 },
    { token, request: { ...write, expectedBoot: undefined } },
  ])
    assert.throws(() => parseSubmission(bad));
  for (const change of [
    { token: crypto.randomUUID() },
    { realm: "shell" },
    { operation: "instance.ping" },
    { requestId: "other" },
    { boot: "" },
    { extra: 1 },
  ])
    assert.throws(() => parseTicket({ ...ticket, ...change }, token, request));
  const pending = { ticket, status: "pending" };
  const ready = { ticket, status: "ready", reply };
  assert.deepEqual(parseCompletion(ticket, pending), pending);
  assert.deepEqual(parseCompletion(ticket, ready), ready);
  for (const raw of [
    {},
    { ...pending, reply },
    { ticket, status: "ready" },
    { ...ready, extra: 1 },
    { ...ready, ticket: { ...ticket, boot: "B" } },
  ])
    assert.throws(() => parseCompletion(ticket, raw));
});

test("shell module evidence binds every exact ID in order and preserves independent counts", () => {
  const header = {
    version: 1,
    realm: "shell",
    requestId: "modules",
    operation: "shell.moduleStatus",
  };
  const request = { ...header, expectedBoot: "a", input: { moduleIds: ["maps", "draft"] } };
  const token = crypto.randomUUID();
  assert.deepEqual(parseSubmission({ token, request }).request, request);
  for (const moduleIds of [[], [""], [" "], ["maps", "maps"], ["a", "b", "c", "d"]])
    assert.throws(() => parseSubmission({ token, request: { ...request, input: { moduleIds } } }));
  const first = {
    moduleId: "maps",
    configuredCount: 2,
    installedCount: 1,
    enabledCount: 1,
    activeCount: 0,
  };
  const second = {
    moduleId: "draft",
    configuredCount: 0,
    installedCount: 0,
    enabledCount: 0,
    activeCount: 1,
  };
  const reply = (evidence: unknown) => ({
    ...header,
    boot: "a",
    result: { kind: "observed", evidence },
  });
  const valid = reply([first, second]);
  assert.deepEqual(parseShellReply(request, valid), valid);
  for (const evidence of [
    [first],
    [second, first],
    [first, first],
    [first, { ...second, moduleId: "Draft" }],
    [first, { ...second, enabledCount: 1 }],
    [first, { ...second, activeCount: null }],
    [{ ...first, configuredCount: -1 }, second],
    [{ ...first, ready: true }, second],
  ])
    assert.throws(() => parseShellReply(request, reply(evidence)));
});

test("shell selection pins a boot, has no operands and carries only consistent counts", () => {
  const common = {
    version: 1,
    requestId: "selection",
    realm: "shell",
    operation: "shell.mapSelection",
  };
  const request = { ...common, expectedBoot: "one", input: {} };
  const token = crypto.randomUUID();
  const submission = { token, request };
  assert.deepEqual(parseSubmission(submission), submission);
  for (const change of [
    { realm: "game" },
    { expectedBoot: "" },
    { discover: true },
    { input: { file: "other" } },
    { input: { sql: "SELECT File FROM Maps" } },
  ])
    assert.throws(() => parseSubmission({ token, request: { ...request, ...change } }));
  const evidence = { mapScript: "{module}/maps/Map.js", rowCount: 5, matchingRowCount: 1 };
  const answer = { ...common, boot: "one", result: { kind: "observed", evidence } };
  assert.deepEqual(parseShellReply(request, answer), answer);
  for (const change of [
    { requestId: "other" },
    { realm: "game" },
    { operation: "instance.ping" },
    { boot: "two" },
    { result: { kind: "replaced" } },
  ])
    assert.throws(() => parseShellReply(request, { ...answer, ...change }));
  for (const change of [
    { mapScript: " " },
    { matchingRowCount: null },
    { matchingRowCount: 6 },
    { matchingRowCount: -1 },
    { rowCount: 1.5 },
    { rowCount: Number.MAX_SAFE_INTEGER + 1 },
    { files: [] },
  ]) {
    assert.throws(() =>
      parseShellReply(request, {
        ...answer,
        result: { kind: "observed", evidence: { ...evidence, ...change } },
      })
    );
  }
});

test("eligibility correlates the requested file and preserves independent native counts", () => {
  const common = {
    version: 1,
    requestId: "eligibility",
    realm: "shell",
    operation: "shell.mapEligibility",
  };
  const desiredScript = "{module}/maps/draft.js";
  const request = { ...common, expectedBoot: "one", input: { desiredScript } };
  const token = crypto.randomUUID();
  for (const input of [
    {},
    { desiredScript: " " },
    { desiredScript: "a\nb" },
    { desiredScript, selectedScript: "forged" },
  ])
    assert.throws(() => parseSubmission({ token, request: { ...request, input } }));
  const evidence = {
    desiredScript,
    selectedScript: "other",
    rowCount: 21,
    matchingRowCount: 2,
    standardRowCount: 1,
    matchingChoiceCount: 1,
    eligibleChoiceCount: 1,
  };
  const answer = { ...common, boot: "one", result: { kind: "observed", evidence } };
  assert.deepEqual(parseShellReply(request, answer), answer);
  for (const change of [
    { desiredScript: "other" },
    { selectedScript: "" },
    { rowCount: 1 },
    { matchingRowCount: 0 },
    { standardRowCount: 0 },
    { matchingChoiceCount: 0 },
    { eligibleChoiceCount: 2 },
    { eligibleChoiceCount: -1 },
    { authorized: true },
  ]) {
    assert.throws(() =>
      parseShellReply(request, {
        ...answer,
        result: { kind: "observed", evidence: { ...evidence, ...change } },
      })
    );
  }
  for (const change of [{ boot: "two" }, { operation: "shell.mapSelection" }])
    assert.throws(() =>
      parseShellReply(request, {
        ...answer,
        ...change,
        result: { kind: "refused", reason: "unavailable" },
      })
    );
});

test("shell changes require one exact setup, coherent step and correlated outcome", () => {
  const setup = {
    mapScript: "{civ7-controller}/maps/studio-run.js",
    mapSize: "MAPSIZE_STANDARD",
    mapSeed: -456,
    gameSeed: 789,
    playerCount: 6,
    gameOptions: {},
    mapOptions: {},
    playerOptions: [],
  };
  const expected = {
    mapScript: setup.mapScript,
    mapSize: setup.mapSize,
    mapSeed: -456,
    gameSeed: 789,
    revision: 7,
    playerCount: 6,
    defaultPlayers: 8,
    human: true,
    step: "ready" as const,
  };
  const request = {
    ...header,
    realm: "shell",
    expectedBoot: "A",
    operation: "shell.hostStart",
    input: { setup, expected },
  };
  const reply = {
    ...header,
    realm: "shell",
    boot: "A",
    operation: request.operation,
    result: { kind: "returned", accepted: false },
  };
  assert.deepEqual(parseShellReply(request, reply), reply);
  const noValue = { ...reply, result: { kind: "unknown", returned: "void" } };
  assert.deepEqual(parseShellReply(request, noValue), noValue);
  for (const change of [
    { mapScript: "catalog" },
    { mapSize: "MAPSIZE_SMALL" },
    { mapSeed: 2147483648 },
    { gameSeed: -2147483649 },
    { playerIds: [0, 2, 1, 3, 4, 5] },
    { overrides: {} },
    { saved: true },
  ]) {
    assert.throws(() =>
      parseShellReply({ ...request, input: { setup: { ...setup, ...change }, expected } }, reply)
    );
  }
  for (const change of [{ step: "human" }, { mapSeed: 789, gameSeed: -456 }, { human: false }]) {
    assert.throws(() =>
      parseShellReply({ ...request, input: { setup, expected: { ...expected, ...change } } }, reply)
    );
  }
  for (const result of [
    { kind: "returned", accepted: 1 },
    { kind: "applied", revision: 7 },
    { kind: "unknown", accepted: false },
    { kind: "unknown", returned: true },
    { kind: "returned", accepted: true, returned: "void" },
  ]) {
    assert.throws(() => parseShellReply(request, { ...reply, result }));
  }
  const operation = "shell.setupInspect";
  assert.throws(() =>
    parseShellReply(
      { ...request, operation, input: { setup } },
      { ...reply, operation, result: { kind: "observed", evidence: { ...expected, mapSeed: 789 } } }
    )
  );
});

test("session observations accept sparse facts and reject invented readiness or authority", () => {
  for (const realm of ["shell", "game"] as const) {
    const base = { ...header, realm, operation: realm + ".sessionObserve" };
    const request = { ...base, expectedBoot: "A", input: {} };
    const parse = realm === "game" ? parseGameReply : parseShellReply;
    const check = (evidence: unknown, boot = "A") =>
      parse(request, { ...base, boot, result: { kind: "observed", evidence } }).result;
    assert.equal(check({ inLoading: false }).kind, "observed");
    assert.throws(() => check({ inLoading: false }, "B"));
    assert.throws(() => check({}));
    assert.throws(() => check({ inLoading: true, allowed: true }));
    assert.throws(() =>
      parse(
        { ...request, input: { send: true } },
        { ...base, boot: "A", result: { kind: "observed", evidence: { inLoading: true } } }
      )
    );
    if (realm === "shell") {
      assert.equal(
        check({ foregroundMainMenu: true, interactiveMainMenu: true, inLoading: false }).kind,
        "observed"
      );
      assert.throws(() =>
        check({ foregroundMainMenu: false, interactiveMainMenu: true, inLoading: false })
      );
      assert.throws(() =>
        check({ foregroundMainMenu: true, interactiveMainMenu: true, inLoading: true })
      );
      assert.throws(() => check({ loadingState: "GameStarted" }));
    } else {
      const ready = {
        loadingState: "WaitingForUIReady",
        viewer: { kind: "participant", playerId: 0, turn: 0 },
        manualBegin: true,
      };
      assert.equal(check(ready).kind, "observed");
      assert.throws(() => check({ ...ready, loadingState: "GameStarted" }));
      assert.throws(() => check({ ...ready, viewer: { kind: "observer" } }));
      assert.throws(() => check({ viewer: { kind: "participant", playerId: -1, turn: 0 } }));
      assert.throws(() => check({ foregroundMainMenu: true }));
    }
  }
});

test("desktop exit binds an empty request to one shell boot and never reports closure", () => {
  const base = { ...header, realm: "shell", operation: "shell.exitToDesktop" };
  const request = { ...base, expectedBoot: "A", input: {} };
  assert.deepEqual(parseShellRequest(request), request);
  for (const change of [{ realm: "game" }, { expectedBoot: undefined }, { input: { force: true } }])
    assert.throws(() => parseShellRequest({ ...request, ...change }));
  const check = (result: unknown, boot = "A") =>
    parseShellReply(request, { ...base, boot, result }).result;
  for (const result of [
    { kind: "dispatched" },
    { kind: "dispatched", returned: true },
    { kind: "indeterminate" },
    { kind: "refused", reason: "unavailable" },
  ])
    assert.deepEqual(check(result), result);
  assert.equal(check({ kind: "replaced" }, "B").kind, "replaced");
  assert.throws(() => check({ kind: "dispatched" }, "B"));
  assert.throws(() => check({ kind: "dispatched", closed: true }));
  assert.throws(() => check({ kind: "closed" }));
});

test("draft wire keeps overrides separate from lifecycle fields and verifies ready choices", () => {
  const setup = {
    mapScript: "{civ7-controller}/maps/studio-run.js",
    mapSize: "MAPSIZE_LARGE",
    mapSeed: -12,
    gameSeed: 10,
    gameOptions: { Difficulty: "DIFFICULTY_DEITY" },
    mapOptions: {},
    playerOptions: [{ playerId: 9, options: { PlayerLeader: "LEADER_AUGUSTUS" } }],
  };
  const request = {
    ...header,
    realm: "shell",
    expectedBoot: "A",
    operation: "shell.setupInspect",
    input: { setup },
  };
  assert.deepEqual(parseShellRequest(request), request);
  for (const change of [
    { mapScript: "{mod-swooper-studio-run}/maps/studio-run.js" },
    { mapScript: "{civ7-controller}/maps/other.js" },
    { gameOptions: { Map: "other" } },
    { mapOptions: { MapRandomSeed: 42 } },
    { gameOptions: { SkipStartButton: true } },
    { mapOptions: { Difficulty: "OTHER" } },
    { playerOptions: [...setup.playerOptions, ...setup.playerOptions] },
    { savedConfig: { id: "save", fileName: "../save.Civ7Cfg", displayName: "save" } },
    { gameOptions: { Bad: { raw: "no" } } },
  ])
    assert.throws(() =>
      parseShellRequest({ ...request, input: { setup: { ...setup, ...change } } })
    );
  const refusal = (check: string) =>
    parseShellReply(request, {
      ...header,
      realm: "shell",
      operation: request.operation,
      boot: "A",
      result: { kind: "refused", reason: "unavailable", check },
    });
  assert.equal(refusal("module-civ7-controller").result.kind, "refused");
  assert.equal(refusal("map-eligibility").result.kind, "refused");
  assert.equal(refusal("saved-mod-incompatible").result.kind, "refused");
  assert.equal(refusal("saved-unverified").result.kind, "refused");
  assert.throws(() => refusal("saved-mod-incompatible-private-id"));
  assert.throws(() => refusal("module-mod-swooper-studio-run"));
  assert.throws(() => refusal("module-swooper-maps"));
  const host = { ...request, operation: "shell.hostStart" };
  const base = {
    mapScript: setup.mapScript,
    mapSize: setup.mapSize,
    mapSeed: -12,
    gameSeed: 10,
    human: true,
    step: "ready",
    revision: 3,
    playerCount: 10,
    defaultPlayers: 10,
  };
  const choices = [
    { parameter: "Difficulty", value: "DIFFICULTY_DEITY" },
    { parameter: "PlayerLeader", playerId: 9, value: "LEADER_AUGUSTUS" },
  ];
  const parse = (list: unknown[]) =>
    parseShellRequest({ ...host, input: { setup, expected: { ...base, choices: list } } });
  parse(choices);
  assert.throws(() => parse([]));
  assert.throws(() => parse([choices[0], { ...choices[1], playerId: 8 }]));
  assert.throws(() => parse([choices[0], { ...choices[1], value: "RANDOM" }]));
});

test("named Host binds an installed non-Studio script, signed seeds and exact target roster", () => {
  const setup = {
    modId: "maps",
    mapScript: "{maps}/maps/test.js",
    mapSize: "MAPSIZE_SMALL",
    mapSeed: -2147483648,
    gameSeed: 2147483647,
  };
  const expected = {
    mapScript: setup.mapScript,
    mapSize: setup.mapSize,
    mapSeed: setup.mapSeed,
    gameSeed: setup.gameSeed,
    revision: 7,
    playerCount: 6,
    defaultPlayers: 6,
    human: true,
    step: "ready",
  };
  const inspect = { ...header, realm: "shell", operation: "shell.namedInspect" };
  const refusal = (extra: object) =>
    parseShellReply(
      { ...inspect, expectedBoot: "A", input: { setup } },
      { ...inspect, boot: "A", result: { kind: "refused", reason: "unavailable", ...extra } }
    );
  assert.equal(refusal({}).result.kind, "refused");
  assert.equal(refusal({ check: "size-defaults" }).result.kind, "refused");
  assert.throws(() => refusal({ check: "untrusted-detail" }));
  const base = { ...header, realm: "shell", operation: "shell.namedHost" };
  const reply = { ...base, boot: "A", result: { kind: "returned", accepted: true } };
  const parse = (change = {}, extra = {}) =>
    parseShellReply(
      {
        ...base,
        expectedBoot: "A",
        input: { setup: { ...setup, ...change }, expected: { ...expected, ...extra } },
      },
      reply
    );
  assert.deepEqual(parse(), reply);
  for (const change of [
    { modId: "other" },
    { modId: "civ7-controller", mapScript: "{civ7-controller}/maps/studio-run.js" },
    { modId: "CIV7-CONTROLLER", mapScript: "{CIV7-CONTROLLER}/maps/other.js" },
    { modId: "mod-swooper-studio-run", mapScript: "{mod-swooper-studio-run}/maps/studio-run.js" },
    { mapScript: "{maps}/../test.js" },
    { playerIds: [0] },
    { mapSeed: -2147483649 },
  ])
    assert.throws(() =>
      parse(change, "mapScript" in change ? { mapScript: change.mapScript } : {})
    );
  for (const change of [
    { playerCount: 5 },
    { defaultPlayers: 8 },
    { human: false },
    { gameSeed: 0 },
  ])
    assert.throws(() => parse({}, change));
});

test("return to menu accepts only reviewed active progress and no destination or follow-up", () => {
  const expected = { playerId: 0, observerId: 0, turn: 7, loadingState: "GameStarted" };
  const read = { ...target, operation: "game.returnToMenuObserve", input: {} };
  const send = { ...target, operation: "game.returnToMenuSend", input: { expected } };
  assert.deepEqual(parseGameRequest(send), send);
  const reply = { ...header, boot: "A", operation: read.operation };
  for (const change of [
    { playerId: 1 },
    { turn: -1 },
    { loadingState: "WaitingForUIReady" },
    { isSavedGame: true },
  ]) {
    const evidence = { ...expected, ...change };
    assert.throws(() => parseGameRequest({ ...send, input: { expected: evidence } }));
    assert.throws(() => parseGameReply(read, { ...reply, result: { kind: "observed", evidence } }));
  }
  for (const extra of [
    { destination: "desktop" },
    { start: true },
    { save: true },
    { mapSeed: 1 },
  ]) {
    assert.throws(() => parseGameRequest({ ...read, input: extra }));
    assert.throws(() => parseGameRequest({ ...send, input: { expected, ...extra } }));
  }
  assert.throws(() =>
    parseGameReply(send, { ...reply, operation: send.operation, result: { kind: "arrived" } })
  );
});

test("Begin accepts only waiting evidence for the same participant and no settings", () => {
  const expected = {
    playerId: 0,
    observerId: 0,
    turn: 1,
    loadingState: "WaitingForUIReady",
    mapScript: "map.js",
  };
  const read = { ...target, operation: "game.beginObserve", input: {} };
  const send = { ...target, operation: "game.beginSend", input: { expected } };
  assert.deepEqual(parseGameRequest(send), send);
  const reply = { ...header, boot: "A", operation: send.operation };
  for (const result of [
    { kind: "dispatched", returned: false },
    { kind: "dispatched", returned: 1 },
    { kind: "indeterminate", returned: true },
  ])
    assert.throws(() => parseGameReply(send, { ...reply, result }));
  assert.throws(() => parseGameRequest({ ...read, input: { playerId: 0 } }));
  assert.throws(() => parseGameRequest({ ...send, input: { expected, mapSeed: 1 } }));
  for (const change of [{ observerId: 1 }, { loadingState: "GameStarted" }, { mapSeed: 1 }]) {
    const evidence = { ...expected, ...change };
    assert.throws(() => parseGameRequest({ ...send, input: { expected: evidence } }));
    assert.throws(() =>
      parseGameReply(read, {
        ...header,
        operation: read.operation,
        boot: "A",
        result: { kind: "observed", evidence },
      })
    );
  }
});
