import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { readFile, symlink } from "node:fs/promises";
import { createServer, type Socket } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";

const home = process.cwd();
const bin = join(home, "civ7");
const orientation = process.argv[2] === "orientation";
if (orientation) {
  assert.equal(
    process.argv[3],
    join(home, "fixture-cli"),
    "requires a CLI with no real host adapters"
  );
  await symlink(process.argv[3], bin);
} else await symlink(fileURLToPath(new URL("../../bin/run.js", import.meta.url)), bin);
const blocking = { owner: 0, id: 11, type: 10 };
const unitId = { owner: 0, id: 7, type: 26 };
let nativeUnitId = unitId;
let unitLocation = { x: 1, y: 5 };
const cityId = { owner: 0, id: 3, type: 1 };
let selectedCity = cityId;
let gameActive: boolean | undefined = true;
let foreground: object | undefined;
let controllerMissing = false;
let nativeActions = 0;
const gameContext = { localPlayerID: 0, hasSentTurnComplete: () => false };
const panel = {
  canEndTurn: () => true,
  canUnreadyTurn: () => false,
  sendEndTurn: () => nativeActions++,
  sendUnreadyTurn: () => nativeActions++,
};
const context = createContext({
  document: {
    querySelector: () => ({
      maybeComponent: panel,
      querySelector: () => ({ classList: { contains: () => false } }),
    }),
  },
  GameContext: gameContext,
  UI: { Player: { getFirstReadyUnit: () => unitId, getHeadSelectedCity: () => selectedCity } },
  WorldInput: { requestMoveOperation: () => nativeActions++ },
  Units: {
    get: () => ({
      id: nativeUnitId,
      location: unitLocation,
      Health: { damage: 0 },
      Movement: { movementMovesRemaining: 0 },
    }),
  },
  Cities: {
    get: (id: typeof cityId) =>
      id.owner === cityId.owner && id.id === cityId.id && id.type === cityId.type
        ? { id: cityId, name: "Recorded city", population: 7, isTown: false }
        : undefined,
  },
  Autoplay: { isActive: false },
  EndTurnBlockingTypes: { NONE: 0 },
  IgnoreNotificationType: { DISMISSED: 3 },
  Game: {
    turn: 41,
    getTurnDate: () => "100 BC",
    Notifications: {
      getIdsForPlayer: () => [{ owner: 0, id: 10 }, blocking],
      getEndTurnBlockingType: () => 5,
      findEndTurnBlocking: () => blocking,
      find: (id: typeof blocking) => ({
        Summary: "Recorded decision",
        CanUserDismiss: false,
        Target:
          id.owner === blocking.owner && id.id === blocking.id && id.type === blocking.type
            ? cityId
            : null,
      }),
      getType: () => 12,
      getTypeName: () => "NOTICE",
    },
  },
});
// Execute the actual built entry for each document with fixture globals and a Tuner peer.
async function loadDocument(realm: "game" | "shell" = "game") {
  const code = await readFile(
    new URL(`../../../civ7-controller-mod/dist/mod/ui/${realm}.js`, import.meta.url),
    "utf8"
  );
  const script = new SourceTextModule(code, { context });
  await script.link((specifier) => {
    assert.equal(specifier, "/core/ui/context-manager/context-manager.js");
    return new SyntheticModule(
      ["ContextManager"],
      function () {
        this.setExport("ContextManager", {
          isGameActive: () => gameActive,
          getCurrentTarget: () => foreground,
        });
      },
      { context }
    );
  });
  await script.evaluate();
  assert.equal(typeof context.Civ7ControllerV1, "function");
  assert.equal(typeof context.Civ7ControllerV1.begin, "function");
  assert.equal(typeof context.Civ7ControllerV1.take, "function");
}
await loadDocument();

const operations: string[] = [];
let readRequestId: string | undefined;
let replaceBefore:
  | "game.sessionObserve"
  | "game.turnObserve"
  | "game.mapVisibility"
  | "game.mapGrid"
  | "game.mapSummary"
  | "game.unitPath"
  | undefined;
let discoveredBoot: string | undefined;
let watchBoots: string[] | undefined;
let gridCollection: "pending" | "replace" | undefined;
let legacySummary = false;
let alterGridReply: ((serialized: string) => string) | undefined;
const sockets = new Set<Socket>();
let connections = 0;
let failure: unknown;
const server = createServer((socket) => {
  connections++;
  sockets.add(socket);
  socket.once("close", () => sockets.delete(socket));
  void serve(socket).catch((error) => {
    failure = error;
    socket.destroy();
  });
});

// App UI returns strings immediately and serializes a Promise as {} without awaiting it.
function tunerOutput(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

async function replaceDocument() {
  context.document = { ...context.document };
  await loadDocument();
}

function controllerPeer() {
  // Tickets belong to this socket. Parse only the two closed calls, never evaluate received JS.
  const begin = "CMD:65535:globalThis.Civ7ControllerV1.begin(";
  const take = "CMD:65535:globalThis.Civ7ControllerV1.take(";
  const tickets = new Map<string, { ticket: unknown; replaced: boolean }>();
  return async (message: string) => {
    assert(message.endsWith(")"));
    if (message.startsWith(begin)) {
      const input = JSON.parse(message.slice(begin.length, -1));
      const { token, request } = input;
      const { operation, requestId, realm } = request;
      operations.push(operation);
      const mapRead =
        operation === "game.mapVisibility" ||
        operation === "game.mapGrid" ||
        operation === "game.mapSummary" ||
        operation === "game.unitPath";
      if (mapRead) readRequestId = requestId;
      if (!orientation) assert.equal(realm, "game");
      else
        assert(
          ["instance.ping", "game.sessionObserve", "shell.sessionObserve"].includes(operation)
        );
      if (operation === "instance.ping") {
        // Keep player, turn and HUD unchanged. Only the second sample's document changes.
        if (watchBoots?.length === 1) await replaceDocument();
      } else if (orientation || watchBoots || mapRead || operation === "game.turnObserve") {
        assert.ok(discoveredBoot);
        assert.equal(request.expectedBoot, discoveredBoot);
      }
      const replaced = replaceBefore === operation;
      if (replaced) {
        replaceBefore = undefined;
        await replaceDocument();
      }
      if (controllerMissing) return "undefined";
      const output = tunerOutput(context.Civ7ControllerV1.begin(input));
      const ticket = JSON.parse(output);
      if (orientation && ticket.status === "unavailable") {
        assert.equal(operation, "instance.ping");
        assert.equal(realm, "shell");
        return output;
      }
      assert.ok(ticket.boot);
      assert.deepEqual(ticket, { token, requestId, realm, operation, boot: ticket.boot });
      assert(!tickets.has(token));
      tickets.set(token, { ticket, replaced });
      return output;
    }

    assert(message.startsWith(take));
    const ticket = JSON.parse(message.slice(take.length, -1));
    const submitted = tickets.get(ticket.token);
    assert.ok(submitted, "collection must follow submission on this socket");
    assert.deepEqual(submitted.ticket, ticket);
    const grid = ticket.operation === "game.mapGrid";
    if (grid && gridCollection === "pending") {
      // Hold the real reply for one poll, even if the VM has already finished the operation.
      gridCollection = undefined;
      return JSON.stringify({ ticket, status: "pending" });
    }
    const displaced = grid && gridCollection === "replace";
    if (displaced) {
      gridCollection = undefined;
      await replaceDocument();
    }
    const output = tunerOutput(context.Civ7ControllerV1.take(ticket));
    const collected = JSON.parse(output);
    if (displaced) assert.deepEqual(collected, { status: "missing" });
    if (collected.status === "pending") return output;
    tickets.delete(ticket.token);
    if (displaced) return output;
    assert.equal(collected.status, "ready");
    assert.deepEqual(collected.ticket, ticket);
    const { reply } = collected;
    assert.equal(reply.boot, ticket.boot);
    if (ticket.operation === "instance.ping") {
      discoveredBoot = reply.boot;
      watchBoots?.push(reply.boot);
    }
    if (submitted.replaced) {
      assert.notEqual(reply.boot, discoveredBoot);
      assert.equal(reply.result.kind, "replaced");
    }
    if (legacySummary && ticket.operation === "game.mapSummary") {
      legacySummary = false;
      assert.equal(reply.result.kind, "observed");
      Reflect.deleteProperty(reply.result.evidence, "mapScript");
      Reflect.deleteProperty(reply.result.evidence, "loadingState");
      return JSON.stringify(collected);
    }
    return grid && alterGridReply ? alterGridReply(output) : output;
  };
}

async function serve(socket: Socket) {
  const command = controllerPeer();
  let pending = Buffer.alloc(0);
  for await (const chunk of socket) {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length >= 8) {
      const end = 8 + pending.readUInt32LE(0);
      if (pending.length < end) break;
      const listener = pending.readUInt32LE(4);
      const message = pending.subarray(8, end - 1).toString();
      pending = pending.subarray(end);
      const parts: string[] = [];
      if (message === "LSQ:") parts.push("65535", "App UI", "1", "Tuner");
      else parts.push(await command(message));
      const payload = Buffer.from(parts.join("\0") + "\0");
      const frame = Buffer.alloc(payload.length + 8);
      frame.writeUInt32LE(payload.length, 0);
      frame.writeUInt32LE(listener, 4);
      payload.copy(frame, 8);
      // Split a large reply inside its payload. The host must wait for the complete frame.
      if (payload.length > 65536) {
        socket.write(frame.subarray(0, 65536));
        await new Promise<void>((resolve) => setImmediate(resolve));
        socket.write(frame.subarray(65536));
      } else socket.write(frame);
    }
  }
}

server.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
assert(address && typeof address !== "string");
const port = String(address.port);
let probeCount = 0;

async function invoke(argv: string[], expected: boolean | number = true, host = "127.0.0.1") {
  operations.length = 0;
  readRequestId = undefined;
  discoveredBoot = undefined;
  const child = spawn(bin, argv, {
    timeout: 15000,
    env: {
      PATH: process.env.PATH,
      HOME: home,
      TMPDIR: home,
      XDG_CACHE_HOME: home,
      XDG_DATA_HOME: home,
      XDG_CONFIG_HOME: home,
      CI: "1",
      OCLIF_SKIP_NEW_VERSION_CHECK: "true",
      NO_COLOR: "1",
      CIV7_TUNER_HOST: host,
      CIV7_TUNER_PORT: port,
    },
  });
  let stdout = "",
    stderr = "";
  child.stdout.on("data", (data) => {
    stdout += data;
  });
  child.stderr.on("data", (data) => {
    stderr += data;
  });
  const [status, signal] = await once(child, "close");
  if (failure) throw failure;
  assert.equal(signal, null, stderr);
  if (watchBoots || orientation) assert.equal(stderr, "");
  if (orientation)
    assert.equal(await readFile(join(home, "probes"), "utf8"), "count\n".repeat(++probeCount));
  assert.equal(
    typeof expected === "number" ? status : status === 0,
    expected,
    [argv.join(" "), status, stdout, stderr].join("\n")
  );
  assert.equal(sockets.size, 0, "Tuner socket outlived CLI finalization");
  if ((argv[2] === "grid" || argv[2] === "summary") && (expected === 0 || expected === 1)) {
    assert.equal(stderr, "");
    assert.match(stdout, /^[^\r\n]+\n$/);
  }
  return stdout;
}
const visibility = ["game", "map", "visibility", "--json"];
const grid = ["game", "map", "grid", "--json"];
const preview = ["game", "play", "unit", "move-preview", "--json"];
async function readMap(
  operation: "game.mapVisibility" | "game.mapGrid" | "game.mapSummary" | "game.unitPath",
  argv: string[],
  expected: 0 | 1
) {
  const before = connections;
  const output = JSON.parse(await invoke(argv, expected));
  assert.equal(connections, before + 1);
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve", operation]);
  assert.ok(readRequestId);
  assert.equal(output.result.requestId, readRequestId);
  assert.equal(output.ok, expected === 0);
  if (expected === 1) {
    assert.deepEqual(output, {
      ok: false,
      result: { requestId: readRequestId, status: "failed", reason: "unavailable" },
    });
  } else {
    assert.equal(output.result.status, "confirmed");
    assert.equal(output.result.value.target.realm, "game");
    assert.equal(output.result.value.target.boot, discoveredBoot);
  }
  return output.result.value;
}

function readVisibility(bounds: string, expected: 0 | 1) {
  return readMap("game.mapVisibility", [...visibility, "--bounds", bounds], expected);
}

function readGrid(bounds: string, expected: 0 | 1) {
  return readMap("game.mapGrid", [...grid, "--bounds", bounds], expected);
}

const states = { VISIBLE: 0, REVEALED: 7, HIDDEN: 3 };
const playerIds = { NO_PLAYER: -1, OBSERVER_ID: 99 };

async function checkOrientation() {
  const args = ["game", "status", "--session"];
  controllerMissing = true;
  const missing = JSON.parse(await invoke([...args, "--json"], 0));
  assert.equal(missing.session.tuner.status, "observed");
  assert.deepEqual(missing.session.controller, { status: "unavailable" });
  assert.deepEqual(operations, ["instance.ping"]);
  controllerMissing = false;
  const read = async (realm: "game" | "shell") => {
    const stdout = await invoke([...args, "--json"], 0);
    assert.match(stdout, /^[^\r\n]+\n$/);
    const { ok, session } = JSON.parse(stdout);
    assert.equal(ok, true);
    assert.deepEqual(session.process, { status: "observed", count: 1 });
    assert.equal(session.tuner.status, "observed");
    assert.equal(session.tuner.port, Number(port));
    assert.equal(session.controller.status, "matched");
    assert.equal(session.controller.target.realm, realm);
    assert.equal(session.controller.target.boot, discoveredBoot);
    assert.deepEqual(
      operations,
      realm === "game"
        ? ["instance.ping", "instance.ping", "game.sessionObserve"]
        : ["instance.ping", "shell.sessionObserve"]
    );
    return session.controller;
  };

  // No action panel, map dimensions, daemon or Play grant.
  context.document.querySelector = () => null;
  context.PlayerIds = playerIds;
  context.Players = { isParticipant: (id: number) => id === 7 };
  context.GameContext = { localPlayerID: 7, localObserverID: 7 };
  context.UIGameLoadingState = { WaitingForUIReady: 6, WaitingToStart: 7, GameStarted: 13 };
  context.UI = {
    isInGame: () => true,
    isInLoading: () => true,
    isMultiplayer: () => false,
    getGameLoadingState: () => 6,
    notifyUIReady: () => nativeActions++,
  };
  context.Loading = { isLoaded: true };
  context.Automation = { isActive: false };
  context.Configuration = {
    getMap: () => ({ script: "{civ7-controller}/maps/studio-run.js" }),
    getGame: () => ({ isHotseat: false, isNetworkMultiplayer: false, skipStartButton: false }),
  };
  const waiting = await read("game");
  assert.equal(waiting.gameActive, true);
  assert.deepEqual(waiting.evidence.viewer, { kind: "participant", playerId: 7, turn: 41 });
  assert.equal(waiting.evidence.loadingState, "WaitingForUIReady");
  assert.equal(waiting.evidence.manualBegin, true);
  gameActive = undefined;
  context.GameContext.localPlayerID = playerIds.NO_PLAYER;
  context.GameContext.localObserverID = playerIds.NO_PLAYER;
  const partial = await read("game");
  assert.equal(partial.gameActive, undefined);
  assert.equal(partial.evidence.loadingState, "WaitingForUIReady");
  assert.equal(partial.evidence.viewer, undefined);
  assert.equal(partial.evidence.manualBegin, undefined);

  gameActive = true;
  context.GameContext.localObserverID = playerIds.OBSERVER_ID;
  const spectator = await read("game");
  assert.deepEqual(spectator.evidence.viewer, { kind: "observer" });
  assert.equal(spectator.evidence.manualBegin, undefined);
  replaceBefore = "game.sessionObserve";
  const changed = await read("game");
  assert.equal(changed.evidence, undefined);
  assert.equal(replaceBefore, undefined);

  const movie = { children: { length: 0 } };
  const classList = { contains: () => false };
  const root = {
    tagName: "MAIN-MENU",
    maybeComponent: {
      mainMenuActivated: true,
      inSubScreen: false,
      canPerformInputs: () => nativeActions++,
    },
    classList,
    getAttribute: () => null,
    querySelector: (selector: string) => (selector === "#MainMenuSlot" ? { classList } : movie),
  };
  foreground = root;
  context.document = {};
  context.UI = {
    isInShell: () => true,
    isInGame: () => false,
    isInLoading: () => false,
    canExitToDesktop: () => nativeActions++,
  };
  await loadDocument("shell");
  assert.deepEqual((await read("shell")).evidence, {
    foregroundMainMenu: true,
    interactiveMainMenu: true,
    inLoading: false,
  });
  movie.children.length = 1;
  const obscured = await invoke(args, 0);
  assert.match(obscured, /Interactive main menu: no/);
  assert(!existsSync(join(home, "calls")));
}

async function checkSummary() {
  const command = ["game", "map", "summary"];
  const argv = [...command, "--json"];
  const help = await invoke([...command, "--help"]);
  assert.match(help, /map script/);
  assert.match(help, /WaitingForUIReady/);
  assert.match(help, /WaitingToStart/);
  assert.match(help, /GameStarted/);
  await invoke([...argv, "--player-id", "7"], false);
  assert.equal(connections, 0);

  gameActive = false;
  assert.deepEqual(JSON.parse(await invoke(argv, 1)), {
    ok: false,
    result: { source: "cli", status: "not-dispatched", reason: "No verified game target." },
  });
  assert.deepEqual(operations, ["instance.ping"]);
  gameActive = true;

  // A nonzero player, distinct signed limits and no plot or sight bindings.
  context.PlayerIds = playerIds;
  context.GameContext = { ...gameContext, localPlayerID: 7, localObserverID: 7 };
  context.Players = { isParticipant: (id: number) => id === 7 };
  context.GameplayMap = { getGridWidth: () => 32, getGridHeight: () => 16 };
  let mapSeed = -2147483648;
  let gameSeed: number | undefined = 2147483647;
  const states = { WaitingForUIReady: 6, WaitingToStart: 7, GameStarted: 13 };
  let loadingState = states.WaitingForUIReady;
  context.UIGameLoadingState = states;
  context.UI.getGameLoadingState = () => loadingState;
  let mapScript: string | undefined = "{orison-heartlands}/maps/orison-heartlands.js";
  context.Configuration = {
    getMap: () => ({ mapSeed, script: mapScript }),
    getGame: () => ({ gameSeed }),
  };
  const read = (expected: 0 | 1) => readMap("game.mapSummary", argv, expected);

  // The same waiting document can answer ping before its action panel is available.
  const querySelector = context.document.querySelector;
  context.document.querySelector = () => null;
  assert.deepEqual(JSON.parse(await invoke(argv, 1)), {
    ok: false,
    result: {
      source: "cli",
      status: "not-dispatched",
      reason: "Cannot identify the local player on the verified target.",
    },
  });
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve"]);
  const waitingBoot = discoveredBoot;
  context.document.querySelector = querySelector;
  const waiting = await read(0);
  assert.equal(waiting.target.boot, waitingBoot);
  assert.equal(waiting.loadingState, "WaitingForUIReady");

  loadingState = states.WaitingToStart;
  const first = await read(0);
  assert.deepEqual(first, {
    target: { realm: "game", boot: discoveredBoot, epoch: 1 },
    playerId: 7,
    observerId: 7,
    turn: 41,
    mapSize: { width: 32, height: 16 },
    mapScript,
    loadingState: "WaitingToStart",
    mapSeed,
    gameSeed,
  });
  const human = await invoke(command);
  assert.ok(human.includes(`Configured map script: ${mapScript}`));
  assert.match(human, /Loading state: WaitingToStart/);
  assert.doesNotMatch(human, /GameStarted/);
  assert.match(human, /Map seed: -2147483648/);
  assert.match(human, /Game seed: 2147483647/);
  assert.match(human, /override the map seed/);

  // A previous Controller can still answer ping but lacks the new summary fields.
  legacySummary = true;
  await read(1);
  assert.equal(legacySummary, false);
  loadingState = -1;
  await read(1);
  loadingState = states.GameStarted;
  mapScript = undefined;
  await read(1);
  mapScript = "{civ7-controller}/maps/studio-run.js";
  gameSeed = undefined;
  await read(1);
  mapSeed = 0;
  gameSeed = 0;
  replaceBefore = "game.mapSummary";
  await read(1);
  assert.equal(replaceBefore, undefined);
  const fresh = await read(0);
  assert.notEqual(fresh.target.boot, first.target.boot);
  assert.equal(fresh.mapScript, mapScript);
  assert.equal(fresh.loadingState, "GameStarted");
  assert.equal(fresh.mapSeed, 0);
  assert.equal(fresh.gameSeed, 0);
}

async function checkGrid() {
  await invoke([...grid, "--help"]);
  assert.equal(await invoke(grid, 2), "");
  await invoke([...grid, "--bounds", "1,5"], false);
  await invoke([...grid, "--bounds", "0,0,27,19"], false);
  await invoke([...grid, "--bounds", "1,5,1,1", "--include-hidden"], false);
  assert.equal(connections, 0, "grid usage errors must stay disconnected");

  context.RevealedStates = states;
  context.PlayerIds = playerIds;
  const { VISIBLE, REVEALED, HIDDEN } = states;
  // A fixed player zero would pass the other CLI reads.
  const viewer = 7;
  context.GameContext = { ...gameContext, localPlayerID: viewer, localObserverID: viewer };
  context.Players = { isParticipant: (id: number) => id === viewer };
  const samples: number[][] = [];
  const details: [string, number, number][] = [];
  const terrainType = "TERRAIN_COAST";
  const biomeType = "BIOME_MARINE";
  let sight = [VISIBLE, REVEALED, HIDDEN];
  let afterTerrain: (() => void) | undefined;
  context.GameInfo = {
    Terrains: { lookup: (id: number) => (id === 31 ? { TerrainType: terrainType } : undefined) },
    Biomes: { lookup: (id: number) => (id === 17 ? { BiomeType: biomeType } : undefined) },
  };
  context.GameplayMap = {
    getGridWidth: () => 32,
    getGridHeight: () => 16,
    getRevealedState(player: number, x: number, y: number) {
      samples.push([player, x, y]);
      return player === viewer && y === 5 ? sight[x - 1] : undefined;
    },
    getTerrainType(x: number, y: number) {
      details.push(["terrain", x, y]);
      afterTerrain?.();
      return 31;
    },
    getBiomeType(x: number, y: number) {
      details.push(["biome", x, y]);
      return 17;
    },
  };
  const visible = (x: number, y: number) => ({
    x,
    y,
    visibility: "visible",
    terrainType,
    biomeType,
  });
  const hidden = { x: 3, y: 5, visibility: "hidden" };
  // A replacement during identification prevents even a grid envelope. After identification
  // the envelope arrives, but the new Controller must refuse it before the first plot read.
  const cell = "1,5,1,1";
  replaceBefore = "game.turnObserve";
  const stale = JSON.parse(await invoke([...grid, "--bounds", cell], 1));
  assert.equal(replaceBefore, undefined);
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve"]);
  assert.deepEqual(stale, {
    ok: false,
    result: {
      source: "cli",
      status: "not-dispatched",
      reason: "Cannot identify the local player on the verified target.",
    },
  });
  replaceBefore = "game.mapGrid";
  await readGrid(cell, 1);
  assert.equal(replaceBefore, undefined);
  const oldBoot = discoveredBoot;
  assert.deepEqual(samples, []);
  assert.deepEqual(details, []);

  // Poll the ticket again, never the original request. readGrid checks one grid operation
  // and one connection. The terrain/biome counters below also catch duplicate execution.
  gridCollection = "pending";
  const one = await readGrid(cell, 0);
  assert.equal(gridCollection, undefined);
  assert.notEqual(one.target.boot, oldBoot);
  assert.ok(samples.length > 0);
  for (const sample of samples) assert.deepEqual(sample, [viewer, 1, 5]);
  assert.deepEqual(one, {
    target: { realm: "game", boot: discoveredBoot, epoch: 1 },
    playerId: viewer,
    observerId: viewer,
    turn: 41,
    mapSize: { width: 32, height: 16 },
    bounds: { x: 1, y: 5, width: 1, height: 1 },
    plots: [visible(1, 5)],
  });
  assert.deepEqual(details.splice(0), [
    ["terrain", 1, 5],
    ["biome", 1, 5],
  ]);
  assert.deepEqual((await readGrid("3,5,1,1", 0)).plots, [hidden]);
  assert.deepEqual(details, []);

  // A new App UI document on the same connection cannot supply the old reply.
  gridCollection = "replace";
  await readGrid(cell, 1);
  assert.equal(gridCollection, undefined);
  assert.deepEqual(details.splice(0), [
    ["terrain", 1, 5],
    ["biome", 1, 5],
  ]);

  // Identical counts, different legal detail coordinates. VISIBLE is zero.
  const row = "1,5,3,1";
  assert.deepEqual((await readGrid(row, 0)).plots, [
    visible(1, 5),
    { x: 2, y: 5, visibility: "revealed" },
    hidden,
  ]);
  assert.deepEqual(details.splice(0), [
    ["terrain", 1, 5],
    ["biome", 1, 5],
  ]);
  sight = [REVEALED, VISIBLE, HIDDEN];
  assert.deepEqual((await readGrid(row, 0)).plots, [
    { x: 1, y: 5, visibility: "revealed" },
    visible(2, 5),
    hidden,
  ]);
  assert.deepEqual(details.splice(0), [
    ["terrain", 2, 5],
    ["biome", 2, 5],
  ]);
  afterTerrain = () => {
    sight[1] = REVEALED;
  };
  await readGrid(row, 1);
  assert.deepEqual(details.splice(0), [["terrain", 2, 5]]);
  sight = [REVEALED, VISIBLE, HIDDEN];
  afterTerrain = () => {
    sight = [HIDDEN, VISIBLE, REVEALED];
  };
  await readGrid(row, 1);
  afterTerrain = undefined;

  // Corrupt an otherwise valid reply after the emitted Controller has produced it.
  for (const fault of [
    "immediate Promise serialization",
    "wrong ticket",
    "wrong boot",
    "wrong viewer",
    "missing plot",
    "extra hidden details",
    "cut JSON",
  ]) {
    let injected = false;
    alterGridReply = (serialized) => {
      const collected = JSON.parse(serialized);
      const { reply } = collected;
      const plots = reply.result.evidence.plots;
      assert.equal(plots.length, 3);
      assert.equal(plots[0].visibility, "hidden");
      injected = true;
      if (fault === "immediate Promise serialization") {
        const immediate = tunerOutput(Promise.resolve(serialized));
        assert.equal(immediate, "{}");
        return immediate;
      }
      if (fault === "cut JSON") return serialized.slice(0, -1);
      if (fault === "wrong ticket") collected.ticket.token = crypto.randomUUID();
      else if (fault === "wrong boot") reply.boot = oldBoot;
      else if (fault === "wrong viewer")
        Object.assign(reply.result.evidence, { playerId: 1, observerId: 1 });
      else if (fault === "missing plot") plots.pop();
      else plots[0].terrainType = terrainType;
      return JSON.stringify(collected);
    };
    await readGrid(row, 1);
    assert.ok(injected, fault);
  }

  // Exercise both the cell limit and 128-character keys through the real frame decoder.
  // Unique keys catch a repeated first row even if coordinates arrive in the right order.
  context.GameplayMap.getRevealedState = () => VISIBLE;
  context.GameplayMap.getTerrainType = (x: number, y: number) => y * 32 + x;
  context.GameplayMap.getBiomeType = (x: number, y: number) => y * 32 + x;
  context.GameInfo = {
    Terrains: { lookup: (id: number) => ({ TerrainType: `TERRAIN_${id}`.padEnd(128, "_") }) },
    Biomes: { lookup: (id: number) => ({ BiomeType: `BIOME_${id}`.padEnd(128, "_") }) },
  };
  let bytes = 0;
  alterGridReply = (serialized) => {
    bytes = Buffer.byteLength(serialized);
    return serialized;
  };
  const full = await readGrid("0,0,32,16", 0);
  assert.ok(bytes > 65536);
  assert.deepEqual(
    full.plots,
    Array.from({ length: 512 }, (_, i) => ({
      x: i % 32,
      y: Math.floor(i / 32),
      visibility: "visible",
      terrainType: `TERRAIN_${i}`.padEnd(128, "_"),
      biomeType: `BIOME_${i}`.padEnd(128, "_"),
    }))
  );
}

const prioritiesArgs = ["game", "play", "priorities", "--json"];
const statusArgs = ["game", "status", "--json"];
const turn = ["game", "play", "end-turn", "--json"];

async function checkDiscovery() {
  await invoke(["--help"]);
  await invoke(["--version"]);
  await invoke(["game", "exec"], false);
  await invoke(visibility, false);
  await invoke([...visibility, "--bounds", "0,0,27,19"], false);
  await invoke([...visibility, "--bounds", "1,5,1,1", "--player-id", "0"], false);
  await invoke([...visibility, "--bounds", "1,5,1,1", "--explore"], false);
  await invoke([...preview, "--destination", "1,5"], false);
  await invoke(
    [...preview, "--unit-id", JSON.stringify(unitId), "--destination", "1,5", "--send"],
    false
  );
  const topics = JSON.parse(await invoke(["game", "play", "topics", "--json"]));
  assert.equal(topics.ok, true);
  assert(topics.topics.length > 0);
  await invoke(["game", "play", "end-turn", "--port", "4318", "--send"], false);
  const noToken = JSON.parse(
    await invoke(["game", "autoplay", "--action", "start", "--json"], false)
  );
  assert.equal(noToken.result.status, "not-dispatched");
  assert.equal(noToken.ok, false);
  const refused = JSON.parse(await invoke([...turn, "--send"], false));
  assert.equal(refused.ok, false);
  assert.equal(refused.result.status, "not-dispatched");
  assert.equal(refused.result.dispatch, "not-dispatched");
  assert.match(refused.result.reason, /shared Local API/);
  for (const args of [["game", "health", "--json"], ["game", "status", "--json"], turn]) {
    const invalid = JSON.parse(await invoke(args, false, "not-a-target.invalid"));
    assert.equal(invalid.ok, false);
    assert.match((invalid.health ?? invalid.status ?? invalid.result).reason, /Only 127\.0\.0\.1/);
  }
  assert.equal(connections, 0, "offline commands, errors and refused sends must stay disconnected");
  gameActive = false;
  // The same listener advertises both states even when the game is inactive.
  const health = ["game", "health", "--json"];
  const probeTurn = [...health, "--tuner"];
  const endpoint = { host: "127.0.0.1", port: Number(port) };
  const tunerStates = [
    { id: "65535", name: "App UI" },
    { id: "1", name: "Tuner" },
  ];
  assert.deepEqual(JSON.parse(await invoke(health, 0)), {
    ok: true,
    health: { ...endpoint, ok: true, probe: "states", states: tunerStates },
  });
  assert.equal(connections, 1);
  assert.deepEqual(operations, []);
  const discovery = JSON.parse(await invoke([...health, "--state", "Tuner"], 0));
  assert.deepEqual(discovery, {
    ok: true,
    health: {
      ...endpoint,
      ok: true,
      probe: "states",
      states: tunerStates,
      selectedState: tunerStates[1],
    },
  });
  assert.deepEqual(operations, []);
  assert.deepEqual(JSON.parse(await invoke(probeTurn, 1)), {
    ok: false,
    health: { ok: false, probe: "turn", reason: "No verified game target." },
  });
  assert.deepEqual(operations, ["instance.ping"]);
  const inactive = JSON.parse(await invoke(turn, false));
  assert.equal(inactive.result.status, "not-dispatched");
  assert.deepEqual(operations, ["instance.ping"]);
  gameActive = true;

  // Even a matching active Controller cannot attest to a missing turn.
  context.Game.turn = undefined;
  const missingTurn = JSON.parse(await invoke(probeTurn, 1));
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve"]);
  assert.equal(missingTurn.ok, false);
  assert.equal(missingTurn.health.probe, "turn");
  assert.ok(missingTurn.health.reason);
  assert.equal(missingTurn.health.evidence, undefined);
  context.Game.turn = 41;

  gameContext.localPlayerID = -1;
  const unassigned = JSON.parse(await invoke(statusArgs));
  assert.equal(unassigned.ok, true);
  assert.equal(unassigned.status.observed, true);
  assert.equal(unassigned.status.evidence.turn, 41);
  assert.equal(unassigned.status.evidence.playerId, -1);
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve"]);
  // A verified turn needs neither an assigned player nor map or player globals.
  const verified = JSON.parse(await invoke(probeTurn, 0));
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve"]);
  assert.equal(verified.health.target.realm, "game");
  assert.ok(verified.health.target.boot);
  assert.equal(verified.health.evidence.turn, 41);
  assert.equal(verified.health.evidence.playerId, -1);
  assert.deepEqual(verified, {
    ok: true,
    health: {
      ...endpoint,
      ok: true,
      probe: "turn",
      target: unassigned.status.target,
      evidence: unassigned.status.evidence,
    },
  });
  const noPlayer = JSON.parse(await invoke(prioritiesArgs, false));
  assert.equal(noPlayer.ok, false);
  assert.equal(noPlayer.view.status, "not-dispatched");
  assert.equal(noPlayer.view.reason, "No active local player.");
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve"]);
  assert.equal(nativeActions, 0);
}

async function checkSession() {
  const status = JSON.parse(await invoke(statusArgs));
  assert.equal(status.ok, true);
  assert.equal(status.status.observed, true);
  assert.equal(status.status.evidence.turn, 41);
  assert.equal(status.status.evidence.playerId, 0);
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve"]);
  const check = JSON.parse(await invoke(turn));
  assert.equal(check.ok, true);
  assert.equal(check.result.available, true);
  assert.equal(check.result.before.turn, 41);
  assert.equal(check.result.dispatch, "not-dispatched");
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve", "game.turnObserve"]);

  const notifications = JSON.parse(
    await invoke(["game", "play", "notifications", "list", "--max", "1", "--json"])
  );
  assert.equal(notifications.ok, true);
  assert.deepEqual(notifications.view.blockingNotificationId, blocking);
  assert.equal(notifications.view.notifications[0].summary, "Recorded decision");
  assert.equal(notifications.view.truncated, true);
  assert.deepEqual(operations, ["instance.ping", "game.turnObserve", "game.notificationsObserve"]);

  const ready = JSON.parse(await invoke(["game", "play", "ready-unit", "--json"]));
  assert.deepEqual(ready.view.unitId, unitId);
  assert.equal(ready.view.unit.movesRemaining, 0);
  assert.equal(ready.view.legalOperations, null);
  const { x, y } = ready.view.unit.location;
  const unitBounds = [x, y, 1, 1].join(",");
  // This boot can inspect units even when the optional map globals are missing.
  await readVisibility(unitBounds, 1);
  const sibling = JSON.parse(await invoke(["game", "play", "unit", "ready", "--json"]));
  assert.deepEqual(sibling.view.unitId, unitId);
  const viewer = Object.assign(gameContext, { localObserverID: 0 });
  const reads: number[][] = [];
  Object.assign(context, {
    Players: { isParticipant: (player: number) => player === 0 },
    PlayerIds: playerIds,
    RevealedStates: states,
    GameplayMap: {
      getGridWidth: () => 9,
      getGridHeight: () => 6,
      getRevealedState(player: number, column: number, row: number) {
        reads.push([player, column, row]);
        if (column === 1 && row === 5) return states.VISIBLE;
        if (row === 4) return states.HIDDEN;
        return column === 8 ? states.VISIBLE : states.REVEALED;
      },
    },
  });
  // The game changed after identification. Only a new CLI invocation may sample again.
  replaceBefore = "game.mapVisibility";
  await readVisibility(unitBounds, 1);
  assert.equal(replaceBefore, undefined);
  assert.deepEqual(reads, []);
  const target = JSON.parse(await invoke(statusArgs)).status.target;
  assert.notEqual(target.boot, status.status.target.boot);
  // Change only the reported position between calls. Both coordinates are visible.
  const readyArgs = ["game", "play", "unit", "ready", "--json"];
  const beforeMove = JSON.parse(await invoke(readyArgs)).view;
  assert.deepEqual(beforeMove.unitId, unitId);
  assert.equal(beforeMove.turn, 41);
  const saved = beforeMove.unit.location;
  assert.deepEqual(saved, { x: 1, y: 5 });
  unitLocation = { x: 8, y: 5 };
  const single = await readVisibility([saved.x, saved.y, 1, 1].join(","), 0);
  assert.deepEqual(single, {
    target,
    playerId: 0,
    observerId: 0,
    turn: 41,
    mapSize: { width: 9, height: 6 },
    bounds: { x: 1, y: 5, width: 1, height: 1 },
    counts: { hidden: 0, revealed: 0, visible: 1 },
  });
  assert.deepEqual(reads, [[0, 1, 5]]);
  reads.length = 0;
  const afterMove = JSON.parse(await invoke(readyArgs)).view;
  assert.deepEqual(afterMove.unitId, beforeMove.unitId);
  assert.equal(afterMove.turn, beforeMove.turn);
  const fresh = afterMove.unit.location;
  assert.deepEqual(fresh, { x: 8, y: 5 });
  const moved = await readVisibility([fresh.x, fresh.y, 1, 1].join(","), 0);
  assert.deepEqual(moved, { ...single, bounds: { x: 8, y: 5, width: 1, height: 1 } });
  assert.deepEqual(reads, [[0, 8, 5]]);
  reads.length = 0;
  const corner = await readVisibility("6,4,3,2", 0);
  assert.deepEqual(corner.counts, { hidden: 3, revealed: 2, visible: 1 });
  assert.deepEqual(reads.sort(), [
    [0, 6, 4],
    [0, 6, 5],
    [0, 7, 4],
    [0, 7, 5],
    [0, 8, 4],
    [0, 8, 5],
  ]);
  reads.length = 0;
  viewer.localObserverID = 2;
  await readVisibility(unitBounds, 1);
  viewer.localObserverID = 0;
  await readVisibility("8,5,2,1", 1);
  assert.deepEqual(reads, []);

  // Use only the ID from the earlier read. The current origin is across the map edge.
  const pathArgs = [
    ...preview,
    "--unit-id",
    JSON.stringify(beforeMove.unitId),
    "--destination",
    "1,5",
  ];
  const distances: number[][] = [];
  let obscured = 36;
  let obscuredState = states.REVEALED;
  Object.assign(context.GameplayMap, {
    getLocationFromIndex: (index: number) => ({ x: index % 9, y: Math.floor(index / 9) }),
    getIndexFromLocation: ({ x, y }: { x: number; y: number }) => y * 9 + x,
    getPlotDistance(ax: number, ay: number, bx: number, by: number) {
      distances.push([ax, ay, bx, by]);
      return ay === 5 && by === 5 && ((ax === 8 && bx === 0) || (ax === 0 && bx === 1)) ? 1 : 2;
    },
    getRevealedState(player: number, x: number, y: number) {
      if (player !== 0) return states.HIDDEN;
      return y * 9 + x === obscured ? obscuredState : states.VISIBLE;
    },
  });
  await readMap("game.unitPath", pathArgs, 1); // No native path getter.
  const paths: unknown[] = [];
  Object.assign(context.Units, {
    getPathTo(id: unknown, destination: unknown) {
      paths.push(structuredClone({ id, destination }));
      return { plots: [53, 45, 46], turns: [0, 0, 1] };
    },
  });
  const path = await readMap("game.unitPath", pathArgs, 0);
  assert.deepEqual(paths, [{ id: unitId, destination: { x: 1, y: 5 } }]);
  assert.deepEqual(distances, [
    [8, 5, 0, 5],
    [0, 5, 1, 5],
  ]);
  assert.deepEqual(path, {
    target,
    playerId: 0,
    observerId: 0,
    turn: 41,
    mapSize: { width: 9, height: 6 },
    unitId,
    origin: fresh,
    destination: saved,
    plots: [fresh, { x: 0, y: 5 }, saved],
  });
  // Swap an off-route plot with the interior plot. Visibility totals stay identical.
  obscured = 45;
  await readMap("game.unitPath", pathArgs, 1);
  obscuredState = states.HIDDEN;
  await readMap("game.unitPath", pathArgs, 1);
  assert.equal(paths.length, 3);
  obscured = 46;
  await readMap("game.unitPath", pathArgs, 1);
  obscured = 36;
  nativeUnitId = { ...unitId, type: 2 };
  await readMap("game.unitPath", pathArgs, 1);
  nativeUnitId = unitId;
  replaceBefore = "game.unitPath";
  await readMap("game.unitPath", pathArgs, 1);
  assert.equal(replaceBefore, undefined);
  assert.equal(
    paths.length,
    3,
    "hidden destinations, mismatched units and replaced games stop before path lookup"
  );

  const readyCity = ["game", "play", "ready-city", "--json"];
  const city = JSON.parse(await invoke([...readyCity, "--compact"]));
  assert.deepEqual(city.cityId, cityId);
  assert.equal(city.productionCandidateCount, null);
  const noSelection = { owner: -1, id: -1, type: 0 };
  selectedCity = noSelection;
  const blocked = JSON.parse(await invoke(readyCity, 0));
  assert.equal(blocked.ok, true);
  assert.deepEqual(blocked.view.cityId, cityId);
  assert.equal(blocked.view.city.name, "Recorded city");
  assert.equal(blocked.view.truncated, true);
  assert.equal(blocked.view.productionCandidates, null);
  assert.equal(blocked.view.legalOperations, null);
  selectedCity = cityId;
  const priorities = JSON.parse(await invoke(prioritiesArgs));
  assert.equal(priorities.ok, true);
  assert.equal(priorities.view.playerId, 0);
  assert.equal(priorities.view.sourceStatus.battlefield, "unavailable");
  const rehydrated = JSON.parse(
    await invoke([
      "game",
      "play",
      "rehydrate",
      "--json",
      "--expected-turn",
      "40",
      "--expected-date",
      "100 BC",
    ])
  );
  assert.equal(rehydrated.snapshot.continuity.status, "mismatch");
  assert.deepEqual(rehydrated.snapshot.continuity.checks, [
    { label: "turn", expected: 40, actual: 41, matches: false },
    { label: "turn date", expected: "100 BC", actual: "100 BC", matches: true },
  ]);
  assert.deepEqual(rehydrated.snapshot.readyUnit.unitId, unitId);
  selectedCity = noSelection;
  watchBoots = [];
  const streamed = await invoke([
    "game",
    "watch",
    "--include-ready-city",
    "--include-ready-unit",
    "--count",
    "2",
    "--interval-ms",
    "1",
    "--jsonl",
  ]);
  const observations = streamed
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const sampleOperations = [
    "instance.ping",
    "game.turnObserve",
    "game.notificationsObserve",
    "game.unitReady",
    "game.cityReady",
  ];
  assert.deepEqual(operations, [...sampleOperations, ...sampleOperations]);
  assert.equal(watchBoots.length, 2);
  assert.notEqual(watchBoots[0], watchBoots[1]);
  assert.equal(observations.length, 2);
  for (const [index, observation] of observations.entries()) {
    assert.equal(observation.ok, true);
    assert.equal(observation.target.boot, watchBoots[index]);
    assert.equal(observation.localPlayerId, 0);
    assert.equal(observation.turn, 41);
    assert.deepEqual(observation.readyUnit.unitId, unitId);
    assert.equal(observation.selectedCityId, null);
    assert.deepEqual(observation.nextDecision.notificationId, blocking);
    assert.deepEqual(observation.nextDecision.target, cityId);
    assert.deepEqual(observation.readyCity.cityId, cityId);
  }
  watchBoots = undefined;
}

try {
  const scenario = process.argv[2];
  if (scenario === "orientation") await checkOrientation();
  else if (scenario === "grid") await checkGrid();
  else if (scenario === "summary") await checkSummary();
  else if (scenario === "discovery") await checkDiscovery();
  else if (scenario === "session") await checkSession();
  else assert.fail("Expected a grid, summary, discovery or session fixture");
  assert.equal(nativeActions, 0);
} finally {
  for (const socket of sockets) socket.destroy();
  server.close();
}
