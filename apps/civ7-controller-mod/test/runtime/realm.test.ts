import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { createContext, runInContext, SourceTextModule, SyntheticModule } from "node:vm";
import { TextEncoder as TypeBoxEncoder } from "../../src/typebox-encoder.ts";

type Enter = {
  (request: unknown): Promise<unknown>;
  begin(raw: unknown): string;
  take(raw: unknown): string;
};
const ping = {
  operation: "instance.ping",
  requestId: "discovery",
  version: 1,
  realm: "game",
  discover: true,
};
const artifacts = new URL("../../dist/mod/", import.meta.url);

function setup() {
  const calls: unknown[] = [];
  const component = {
    canEndTurn: () => true,
    canUnreadyTurn: () => false,
    sendEndTurn: () => calls.push("force"),
    sendUnreadyTurn: () => calls.push("unready"),
  };
  let disabled = false;
  const document = {
    querySelector(selector: string) {
      assert.equal(selector, ".action-panel");
      return {
        maybeComponent: component,
        querySelector: (button: string) => {
          assert.equal(button, ".action-panel__button-next-action");
          return { classList: { contains: (name: string) => name === "disabled" && disabled } };
        },
      };
    },
  };
  const autoplay = {
    isActive: false,
    turns: 20,
    isPaused: false,
    isPausedOrPending: false,
    observeAsPlayer: 0,
    returnAsPlayer: 0,
    setTurns(value: number) {
      calls.push(["turns", value]);
      this.turns = value;
    },
    setPause(value: boolean) {
      calls.push(["pause", value]);
      this.isPaused = this.isPausedOrPending = value;
    },
    setObserveAsPlayer(value: number) {
      calls.push(["observe", value]);
      this.observeAsPlayer = value;
    },
    setReturnAsPlayer(value: number) {
      calls.push(["return", value]);
      this.returnAsPlayer = value;
    },
    setActive(value: boolean) {
      calls.push(["active", value]);
      this.isActive = value;
    },
  };
  const game = { turn: 41 };
  const context = { localPlayerID: 0, hasSentTurnComplete: () => false };
  const sandbox = createContext({
    document,
    Game: game,
    GameContext: context,
    Autoplay: autoplay,
  });
  let active = false;
  let reads = 0;
  const manager = {
    isGameActive() {
      reads++;
      return active;
    },
  };
  async function load(realm: "game" | "shell") {
    const code = await readFile(new URL("ui/" + realm + ".js", artifacts), "utf8");
    const script = new SourceTextModule(code, { context: sandbox });
    const dependencies: string[] = [];
    await script.link((specifier) => {
      dependencies.push(specifier);
      return new SyntheticModule(
        ["ContextManager"],
        function () {
          this.setExport("ContextManager", manager);
        },
        { context: sandbox }
      );
    });
    assert.deepEqual(dependencies, ["/core/ui/context-manager/context-manager.js"]);
    await script.evaluate();
    assert.equal("TextEncoder" in sandbox, false);
    assert.equal(typeof sandbox.Civ7ControllerV1, "function");
    return sandbox.Civ7ControllerV1 as Enter;
  }
  return {
    calls,
    component,
    autoplay,
    game,
    context,
    sandbox,
    load,
    manager,
    reads: () => reads,
    setDisabled: (value: boolean) => {
      disabled = value;
    },
    setActive: (value: boolean) => {
      active = value;
    },
  };
}

test("the bundle-local encoder matches UTF-8 at scalar boundaries and for lone surrogates", () => {
  const local = new TypeBoxEncoder();
  const native = new TextEncoder();
  for (const text of [
    "",
    "Civ VII \0\x7f\x80\u07ff\u0800\ud7ff\ue000\uffff\u{10000}\u{10ffff}",
    "\ud800A\udfff\ud800\ud800\udc00\udc00",
  ]) {
    assert.deepEqual(local.encode(text), native.encode(text));
  }
});

test("both emitted modules avoid Unicode property escapes unsupported by App UI", async () => {
  for (const file of ["ui/shell.js", "ui/game.js"]) {
    const code = await readFile(new URL(file, artifacts), "utf8");
    assert.equal(/\\[pP]\{/.test(code), false, file);
  }
});

test("one standalone mod registers both UI realms and the Studio script unconditionally", async () => {
  const xml = await readFile(new URL("civ7-controller.modinfo", artifacts), "utf8");
  // Direct module evaluation bypasses both the loader criterion and the action type.
  const compact = (text: string) => text.trim().replace(/>\s+</g, "><");
  const registration = xml
    .slice(xml.indexOf("<Mod "))
    .replace(/<Properties>[\s\S]*?<\/Properties>/, "");
  assert.equal(
    compact(registration),
    compact(`
    <Mod id="civ7-controller" version="1" xmlns="ModInfo">
      <ActionCriteria>
        <Criteria id="always"><AlwaysMet></AlwaysMet></Criteria>
      </ActionCriteria>
      <ActionGroups>
        <ActionGroup id="shell-civ7-controller" scope="shell" criteria="always">
          <Actions>
            <UpdateDatabase><Item>config/config.xml</Item></UpdateDatabase>
            <UpdateText><Item>text/en_us/MapText.xml</Item></UpdateText>
            <UIScripts><Item>ui/shell.js</Item></UIScripts>
          </Actions>
        </ActionGroup>
        <ActionGroup id="game-civ7-controller" scope="game" criteria="always">
          <Actions>
            <UpdateText><Item>text/en_us/MapText.xml</Item></UpdateText>
            <UpdateDatabase><Item>data/biome-hazards.xml</Item></UpdateDatabase>
            <ImportFiles><Item>maps/studio-run.js</Item></ImportFiles>
            <UIScripts><Item>ui/game.js</Item></UIScripts>
          </Actions>
        </ActionGroup>
      </ActionGroups>
    </Mod>`)
  );
  // Opening a path alone can hide a case mismatch on a case-insensitive filesystem.
  assert.deepEqual((await readdir(artifacts, { recursive: true })).sort(), [
    "civ7-controller.modinfo",
    "config",
    "config/config.xml",
    "data",
    "data/biome-hazards.xml",
    "maps",
    "maps/studio-run.js",
    "text",
    "text/en_us",
    "text/en_us/MapText.xml",
    "ui",
    "ui/game.js",
    "ui/shell.js",
  ]);
  const config = await readFile(new URL("config/config.xml", artifacts), "utf8");
  assert.deepEqual(config.match(/File="[^"]+"/g), ['File="{civ7-controller}/maps/studio-run.js"']);
  const starter = await readFile(new URL("maps/studio-run.js", artifacts), "utf8");
  const line = starter.split("\n", 1)[0];
  const literal = /^const __mapInput = JSON\.parse\((.*)\);$/.exec(line);
  assert.ok(literal);
  const input = JSON.parse(JSON.parse(literal[1]));
  assert.equal(input.kind, "catalog");
  assert.equal(input.config.id, "swooper-earthlike");
  assert.equal(input.runCorrelation, undefined);
});

test("registered scripts expose one versioned entry per document without host services", async () => {
  const fixture = setup();
  const shell = await fixture.load("shell");
  const fixtureShell = JSON.parse(JSON.stringify(await shell({ ...ping, realm: "shell" })));
  assert.deepEqual(fixtureShell.result, { kind: "shell" });
  await assert.rejects(shell(ping));
  assert.equal(fixture.reads(), 0);
  fixture.sandbox.document = {};
  const enter = await fixture.load("game");
  assert.equal(await fixture.load("game"), enter);
  await assert.rejects(shell({ ...ping, realm: "shell" }));
  await assert.rejects(enter({ ...ping, operation: "instance.reset" }));
  await assert.rejects(enter({ ...ping, method: "isGameActive" }));
  await assert.rejects(enter({ ...ping, discover: false }));
  assert.equal(fixture.reads(), 0);
  const first = JSON.parse(JSON.stringify(await enter(ping)));
  assert.notEqual(first.boot, fixtureShell.boot);
  assert.deepEqual(first.result, { kind: "observed", gameActive: false });
  const request = {
    version: 1,
    realm: "game",
    requestId: "p",
    operation: "instance.ping",
    expectedBoot: first.boot,
  };
  fixture.setActive(true);
  assert.deepEqual(JSON.parse(JSON.stringify(await enter(request))).result, {
    kind: "observed",
    gameActive: true,
  });
  fixture.manager.isGameActive = () => {
    throw new Error("secret detail");
  };
  assert.deepEqual(JSON.parse(JSON.stringify(await enter(request))).result, {
    kind: "unavailable",
  });
  const pending = enter(request);
  fixture.sandbox.document = {};
  await assert.rejects(pending, /No qualified Controller reply/);
  const next = await fixture.load("game");
  const replacement = JSON.parse(JSON.stringify(await next(request)));
  assert.notEqual(replacement.boot, first.boot);
  assert.deepEqual(replacement.result, { kind: "replaced" });
  assert.equal(fixture.reads(), 2);
});

async function playing() {
  const fixture = setup();
  const enter = await fixture.load("game");
  const { boot } = JSON.parse(JSON.stringify(await enter(ping)));
  let id = 0;
  const ask = async (
    operation: string,
    input: unknown = {},
    expectedBoot: string = boot,
    requestId = String(++id)
  ) => {
    const request = {
      version: 1,
      realm: "game",
      operation: "game." + operation,
      requestId,
      expectedBoot,
      input,
    };
    const reply = JSON.parse(JSON.stringify(await enter(request)));
    assert.equal(reply.requestId, request.requestId);
    assert.equal(reply.operation, request.operation);
    assert.equal(reply.boot, boot);
    return reply.result;
  };
  return { ...fixture, ask };
}

const visibility = { expectedPlayerId: 0, bounds: { x: 6, y: 4, width: 3, height: 2 } };

async function withMap() {
  const f = await playing();
  f.setActive(true);
  const viewer = Object.assign(f.context, { localObserverID: 0 });
  const states = { VISIBLE: 0, HIDDEN: 3, REVEALED: 7 };
  const ids = { NO_PLAYER: -1, OBSERVER_ID: 99 };
  const reads: [number, number, number][] = [];
  const map = {
    getGridWidth: () => 9,
    getGridHeight: () => 6,
    getRevealedState(player: number, x: number, y: number) {
      reads.push([player, x, y]);
      return [0, 7, 3, 7, 0, 7][reads.length - 1];
    },
  };
  const players = { isParticipant: (id: number): boolean => id === 0 };
  Object.assign(f.sandbox, {
    Players: players,
    PlayerIds: ids,
    RevealedStates: states,
    GameplayMap: map,
  });
  return { ...f, map, states, ids, viewer, players, plots: reads };
}

const summaryQuery = { expectedPlayerId: 0 };
const summaryUnavailable = { kind: "refused", reason: "unavailable" };
const mapScript = "{normal-maps}/maps/large.js";

async function withSummary() {
  const f = await withMap();
  // Exercise the enum supplied by the document, independent of its numeric values.
  const states = { WaitingForUIReady: 19, WaitingToStart: 23, GameStarted: 31 };
  const ui = { getGameLoadingState: () => states.GameStarted };
  const map = { script: mapScript, mapSeed: -1 };
  Object.assign(f.sandbox, {
    UI: ui,
    UIGameLoadingState: states,
    Configuration: { getMap: () => map, getGame: () => ({ gameSeed: 5 }) },
  });
  return { ...f, ui, states, configured: map };
}

async function withRestart() {
  const f = await withSummary();
  const game = {
    previousAgeCount: 0,
    isSavedGame: false,
    isHotseat: false,
    isNetworkMultiplayer: false,
  };
  const calls: string[] = [];
  const ui = Object.assign(f.ui, {
    isInGame: (): boolean => true,
    isMultiplayer: (): boolean => false,
    notifyUIReady: () => calls.push("begin"),
  });
  const network = {
    restartGame(...args: unknown[]) {
      calls.push("restart");
      assert.equal(this, network);
      assert.deepEqual(args, []);
    },
    hostGame: () => calls.push("host"),
  };
  Object.assign(f.sandbox, {
    Network: network,
    Configuration: { getMap: () => ({ script: f.configured.script }), getGame: () => game },
  });
  const observe = () => f.ask("restartObserve", { expectedPlayerId: 0 }, undefined, "restart-1");
  const send = (expected: unknown) => f.ask("restartSend", { expected }, undefined, "restart-1");
  return { ...f, ui, settings: game, calls, network, observe, send };
}

test("Restart dispatches once for duplicate submissions, with no arguments, Begin or Host", async () => {
  const f = await withRestart();
  const { evidence } = await f.observe();
  assert.deepEqual(evidence, {
    playerId: 0,
    observerId: 0,
    turn: 41,
    mapScript,
    loadingState: "GameStarted",
    isMultiplayer: false,
    ...f.settings,
  });
  assert.deepEqual(f.calls, []);
  const results = await Promise.all([f.send(evidence), f.send(evidence)]);
  assert.deepEqual(results.map((r) => r.kind).sort(), ["dispatched", "indeterminate"]);
  assert.deepEqual(f.calls, ["restart"]);
});

test("Restart rejects each pause-menu exclusion even when the caller submits matching evidence", async () => {
  for (const change of ["age", "saved", "network", "hotseat", "multiplayer", "huge"]) {
    const f = await withRestart();
    const original = await f.observe();
    if (change === "age") f.settings.previousAgeCount = 1;
    if (change === "saved") f.settings.isSavedGame = true;
    if (change === "network") f.settings.isNetworkMultiplayer = true;
    if (change === "hotseat") f.settings.isHotseat = true;
    if (change === "multiplayer") f.ui.isMultiplayer = () => true;
    if (change === "huge") f.configured.script = "maps/Earth_HuGe.Civ7Map";
    assert.deepEqual(
      await f.send(original.evidence),
      { kind: "refused", reason: "changed" },
      change
    );
    const current = await f.observe();
    assert.deepEqual(
      await f.send(current.evidence),
      { kind: "refused", reason: "blocked" },
      change
    );
    assert.deepEqual(f.calls, [], change);
  }
});

test("Restart withholds the call after a target change, incomplete facts or loading transition", async () => {
  for (const change of [
    "observer",
    "turn",
    "script",
    "inactive",
    "shell",
    "loading",
    "autoplay",
    "missing",
    "replacement",
    "torn",
  ]) {
    const f = await withRestart();
    const { evidence } = await f.observe();
    assert.deepEqual(await f.ask("restartSend", { expected: evidence }, "old"), {
      kind: "replaced",
    });
    if (change === "observer") f.viewer.localObserverID = 1;
    if (change === "turn") f.game.turn++;
    if (change === "script") f.configured.script = "other.js";
    if (change === "inactive") f.setActive(false);
    if (change === "shell") f.ui.isInGame = () => false;
    if (change === "loading") f.ui.getGameLoadingState = () => f.states.WaitingForUIReady;
    if (change === "autoplay") f.autoplay.isActive = true;
    if (change === "missing") Reflect.deleteProperty(f.settings, "isHotseat");
    if (change === "replacement")
      Object.defineProperty(f.network, "restartGame", {
        get() {
          f.sandbox.document = {};
          return () => f.calls.push("restart");
        },
      });
    if (change === "torn") {
      let reads = 0;
      f.ui.isMultiplayer = () => ++reads === 2;
    }
    assert.equal((await f.send(evidence)).kind, "refused", change);
    assert.deepEqual(f.calls, [], change);
  }
});

test("a throwing Restart cannot be retried in the same document", async () => {
  const f = await withRestart();
  const { evidence } = await f.observe();
  f.network.restartGame = () => {
    f.calls.push("restart");
    throw new Error("lost");
  };
  assert.deepEqual(await f.send(evidence), { kind: "indeterminate" });
  assert.deepEqual(await f.send(evidence), { kind: "indeterminate" });
  assert.deepEqual(f.calls, ["restart"]);
});

test("summary reads the configured script and signed pair with the local loading state, without sight", async () => {
  const f = await withSummary();
  Object.defineProperty(f.sandbox, "RevealedStates", {
    get() {
      throw new Error("No visibility globals");
    },
  });
  const seeds = { mapSeed: -2147483648, gameSeed: -17 };
  const configuration = {
    getMap() {
      assert.equal(this, configuration);
      return { script: mapScript, mapSeed: seeds.mapSeed, gameSeed: 77 };
    },
    getGame() {
      assert.equal(this, configuration);
      return { gameSeed: seeds.gameSeed, mapSeed: 88, script: "wrong.js" };
    },
  };
  f.sandbox.Configuration = configuration;
  for (const pair of [
    seeds,
    { mapSeed: 0, gameSeed: 2147483647 },
    { mapSeed: 123, gameSeed: 123 },
  ]) {
    Object.assign(seeds, pair);
    for (const loadingState of ["WaitingForUIReady", "WaitingToStart", "GameStarted"] as const) {
      f.ui.getGameLoadingState = function () {
        assert.equal(this, f.ui);
        return f.states[loadingState];
      };
      assert.deepEqual(await f.ask("mapSummary", summaryQuery), {
        kind: "observed",
        evidence: {
          ...pair,
          mapScript,
          loadingState,
          playerId: 0,
          observerId: 0,
          turn: 41,
          mapSize: { width: 9, height: 6 },
        },
      });
    }
  }
  assert.deepEqual(f.plots, []);
  assert.deepEqual(f.calls, []);
});

test("summary cannot infer readiness from an active game, an unknown code or a transition", async () => {
  const f = await withSummary();
  const { WaitingToStart, GameStarted } = f.states;
  for (const states of [
    undefined,
    {},
    { GameStarted },
    { WaitingToStart, GameStarted },
    { ...f.states, GameStarted: WaitingToStart },
  ]) {
    f.sandbox.UIGameLoadingState = states;
    assert.deepEqual(await f.ask("mapSummary", summaryQuery), summaryUnavailable);
  }
  f.sandbox.UIGameLoadingState = f.states;
  let reads = 0;
  for (const ui of [
    undefined,
    {},
    { getGameLoadingState: () => 8 },
    {
      getGameLoadingState: () => {
        throw new Error("loading");
      },
    },
    { getGameLoadingState: () => (++reads === 1 ? WaitingToStart : GameStarted) },
  ]) {
    f.sandbox.UI = ui;
    assert.deepEqual(await f.ask("mapSummary", summaryQuery), summaryUnavailable);
  }
  assert.equal(reads, 2);
});

test("summary checks boot and local participation before accessing configuration", async () => {
  const f = await withSummary();
  let accesses = 0;
  Object.defineProperty(f.sandbox, "Configuration", {
    get() {
      accesses++;
      throw new Error("Unexpected configuration access");
    },
  });
  assert.deepEqual(await f.ask("mapSummary", summaryQuery, "stale"), { kind: "replaced" });
  assert.deepEqual(await f.ask("mapSummary", { expectedPlayerId: 1 }), summaryUnavailable);
  f.viewer.localObserverID = 1;
  assert.deepEqual(await f.ask("mapSummary", summaryQuery), summaryUnavailable);
  f.viewer.localObserverID = 0;
  f.players.isParticipant = () => false;
  assert.deepEqual(await f.ask("mapSummary", summaryQuery), summaryUnavailable);
  f.players.isParticipant = (id) => id === 0;
  assert.equal((await f.ask("mapVisibility", visibility)).kind, "observed");
  assert.equal(accesses, 0);
});

test("summary withholds both seeds on missing, malformed, throwing or changing configuration", async () => {
  const f = await withSummary();
  let mapSeed = -1;
  let gameSeed = 42;
  const getMap = () => ({ script: mapScript, mapSeed });
  const getGame = () => ({ gameSeed });
  let scriptReads = 0;
  for (const configuration of [
    undefined,
    { getMap },
    { getGame },
    { getGame, getMap: () => ({}) },
    { getMap, getGame: () => ({ gameSeed: "-17" }) },
    { getGame, getMap: () => ({ mapSeed }) },
    { getGame, getMap: () => ({ mapSeed, script: " " }) },
    { getGame, getMap: () => ({ mapSeed, script: ++scriptReads === 1 ? mapScript : "other.js" }) },
    { getGame, getMap: () => ({ script: mapScript, mapSeed: 2147483648 }) },
    {
      getMap,
      getGame: () => {
        throw new Error("unavailable");
      },
    },
    { getMap, getGame: () => ({ gameSeed: gameSeed++ }) },
    { getGame, getMap: () => ({ script: mapScript, mapSeed: mapSeed++ }) },
  ]) {
    f.sandbox.Configuration = configuration;
    assert.deepEqual(await f.ask("mapSummary", summaryQuery), summaryUnavailable);
  }
});

test("summary rejects a target change during the last seed getter", async () => {
  for (const key of [
    "turn",
    "viewer",
    "size",
    "map",
    "configuration",
    "ui",
    "states",
    "document",
  ]) {
    const f = await withSummary();
    let calls = 0;
    f.sandbox.Configuration = {
      getMap: () => f.configured,
      getGame() {
        if (++calls === 2) {
          if (key === "turn") f.game.turn++;
          if (key === "viewer") f.viewer.localObserverID++;
          if (key === "size") f.map.getGridWidth = () => 11;
          if (key === "map") f.sandbox.GameplayMap = { ...f.map };
          if (key === "configuration") f.sandbox.Configuration = { ...this };
          if (key === "ui") f.sandbox.UI = { ...f.ui };
          if (key === "states") f.sandbox.UIGameLoadingState = { ...f.states };
          if (key === "document") f.sandbox.document = {};
        }
        return { gameSeed: 5 };
      },
    };
    assert.deepEqual(await f.ask("mapSummary", summaryQuery), summaryUnavailable, key);
    assert.equal(calls, 2);
  }
});

const pathQuery = {
  expectedPlayerId: 0,
  unitId: { owner: 0, id: 7, type: 26 },
  destination: { x: 8, y: 4 },
};
const noPath = { kind: "refused", reason: "unavailable" };

async function withPath() {
  const f = await withMap();
  const unit = { id: { ...pathQuery.unitId }, location: { x: 6, y: 4 } };
  const states = new Map<string, number>();
  const distances: number[][] = [];
  const map = Object.assign(f.map, {
    getRevealedState(player: number, x: number, y: number) {
      assert.equal(player, 0);
      return states.get(`${x},${y}`) ?? f.states.VISIBLE;
    },
    getLocationFromIndex: (index: number) => ({ x: index % 9, y: Math.floor(index / 9) }),
    getIndexFromLocation: ({ x, y }: { x: number; y: number }) => y * 9 + x,
    getPlotDistance(ax: number, ay: number, bx: number, by: number) {
      distances.push([ax, ay, bx, by]);
      return ay === by && (bx === ax + 1 || (ax === 8 && bx === 0)) ? 1 : 2;
    },
  });
  const path = { plots: [42, 43, 44] };
  const reads: unknown[] = [];
  const units = {
    get(id: unknown) {
      reads.push(["unit", id]);
      return unit;
    },
    getPathTo(id: unknown, destination: unknown) {
      assert.equal(this, units);
      assert.equal(id, unit.id);
      reads.push(["path", id, destination]);
      return path;
    },
  };
  Object.assign(f.sandbox, {
    Units: units,
    WorldInput: { requestMoveOperation: () => f.calls.push("move") },
  });
  const askPath = () => f.ask("unitPath", pathQuery);
  return {
    ...f,
    unit,
    units,
    map,
    statesByPlot: states,
    distances,
    path,
    nativeReads: reads,
    askPath,
  };
}

test("the path follows the current unit and requires VISIBLE at each exact plot", async () => {
  const f = await withPath();
  const { unitId, destination } = pathQuery;
  const origin = { x: 6, y: 4 };
  for (const state of [f.states.REVEALED, f.states.HIDDEN, 99]) {
    f.statesByPlot.clear();
    f.statesByPlot.set("7,5", state);
    f.nativeReads.length = 0;
    assert.deepEqual(await f.askPath(), {
      kind: "observed",
      evidence: {
        playerId: 0,
        observerId: 0,
        turn: 41,
        mapSize: { width: 9, height: 6 },
        unitId,
        origin,
        destination,
        plots: [origin, { x: 7, y: 4 }, destination],
      },
    });
    assert.deepEqual(JSON.parse(JSON.stringify(f.nativeReads)), [
      ["unit", unitId],
      ["path", unitId, destination],
      ["unit", unitId],
    ]);
    f.statesByPlot.clear();
    f.statesByPlot.set("7,4", state);
    assert.deepEqual(await f.askPath(), noPath);
  }
  assert.deepEqual(f.calls, []);
});

test("a seam is adjacent only when the native distance says so", async () => {
  const f = await withPath();
  f.unit.location.x = 8;
  f.path.plots = [44, 36, 37];
  const query = { ...pathQuery, destination: { x: 1, y: 4 } };
  const preview = await f.ask("unitPath", query);
  assert.deepEqual(preview.evidence.plots, [{ x: 8, y: 4 }, { x: 0, y: 4 }, query.destination]);
  assert.deepEqual(f.distances, [
    [8, 4, 0, 4],
    [0, 4, 1, 4],
  ]);
  f.map.getPlotDistance = () => 2;
  assert.deepEqual(await f.ask("unitPath", query), noPath);
});

test("unqualified viewers, unit IDs and endpoints cannot reach the path getter", async () => {
  const f = await withPath();
  assert.deepEqual(await f.ask("unitPath", pathQuery, "old"), { kind: "replaced" });
  f.viewer.localObserverID = 1;
  assert.deepEqual(await f.askPath(), noPath);
  f.viewer.localObserverID = 0;
  for (const key of ["type", "owner", "id"] as const) {
    f.unit.id[key]++;
    assert.deepEqual(await f.askPath(), noPath);
    f.unit.id[key]--;
  }
  for (const key of ["6,4", "8,4"]) {
    for (const state of [f.states.HIDDEN, f.states.REVEALED, 90]) {
      f.statesByPlot.set(key, state);
      assert.deepEqual(await f.askPath(), noPath);
    }
    f.statesByPlot.clear();
  }
  for (const x of [6, 9]) {
    assert.deepEqual(await f.ask("unitPath", { ...pathQuery, destination: { x, y: 4 } }), noPath);
  }
  assert.equal(
    f.nativeReads.some((entry) => Array.isArray(entry) && entry[0] === "path"),
    false
  );
});

test("a partial, fabricated, nonadjacent or malformed path discloses nothing", async () => {
  const f = await withPath();
  for (const plots of [
    [],
    [42],
    [43, 44],
    [42, 43],
    [42, 44],
    [42, -1, 44],
    [42, 54, 44],
    [42, 43.5, 44],
    [42, ...Array(511).fill(43), 44],
  ]) {
    f.path.plots = plots;
    assert.deepEqual(await f.askPath(), noPath);
  }
  f.path.plots = [42, 43, 44];
  f.map.getIndexFromLocation = () => 42;
  assert.deepEqual(await f.askPath(), noPath);
  f.units.getPathTo = () => {
    throw new Error("private route detail");
  };
  assert.deepEqual(await f.askPath(), noPath);
});

test("a mutable native unit, observer, turn, dimensions or document can invalidate a read", async () => {
  const f = await withPath();
  f.unit.location.x = 5;
  f.units.getPathTo = () => {
    f.unit.location.x = 6;
    return f.path;
  };
  assert.deepEqual(await f.askPath(), noPath);
  assert.equal((await f.askPath()).kind, "observed");
  f.units.getPathTo = () => {
    f.unit.location.x++;
    return f.path;
  };
  assert.deepEqual(await f.askPath(), noPath);
  f.unit.location.x = 6;
  for (const change of [
    () => f.unit.id.type++,
    () => f.viewer.localObserverID++,
    () => f.game.turn++,
    () => {
      f.map.getGridWidth = () => 10;
    },
    () => {
      f.sandbox.document = {};
    },
  ]) {
    f.unit.id.type = 26;
    f.viewer.localObserverID = 0;
    f.map.getGridWidth = () => 9;
    f.units.getPathTo = () => {
      change();
      return f.path;
    };
    assert.deepEqual(await f.askPath(), noPath);
  }
});

async function withGrid() {
  const f = await withMap();
  const details: unknown[] = [];
  const states = new Map([
    ["6,4", f.states.VISIBLE],
    ["7,4", f.states.REVEALED],
  ]);
  const map = Object.assign(f.map, {
    getRevealedState(player: number, x: number, y: number) {
      f.plots.push([player, x, y]);
      return states.get(`${x},${y}`) ?? f.states.HIDDEN;
    },
    getTerrainType(x: number, y: number) {
      details.push(["terrain", x, y]);
      assert.equal(this, map);
      return x === 6 ? 0 : 1;
    },
    getBiomeType(x: number, y: number) {
      details.push(["biome", x, y]);
      assert.equal(this, map);
      return x === 6 ? 2 : 3;
    },
  });
  const info = {
    Terrains: {
      lookup(id: number) {
        details.push(["terrain lookup", id]);
        assert.equal(this, info.Terrains);
        return { TerrainType: id === 0 ? "TERRAIN_COAST" : "TERRAIN_HILL" };
      },
    },
    Biomes: {
      lookup(id: number) {
        details.push(["biome lookup", id]);
        assert.equal(this, info.Biomes);
        return { BiomeType: id === 2 ? "BIOME_MARINE" : "BIOME_PLAINS" };
      },
    },
  };
  f.sandbox.GameInfo = info;
  const grid = (x = 6, width = 1) =>
    f.ask("mapGrid", {
      expectedPlayerId: 0,
      bounds: { x, y: 4, width, height: 1 },
    });
  return { ...f, map, info, details, statesByPlot: states, grid };
}

test("a one-plot grid reads only that plot and returns raw type keys", async () => {
  const f = await withGrid();
  assert.deepEqual(await f.grid(), {
    kind: "observed",
    evidence: {
      playerId: 0,
      observerId: 0,
      turn: 41,
      mapSize: { width: 9, height: 6 },
      bounds: { x: 6, y: 4, width: 1, height: 1 },
      plots: [
        {
          x: 6,
          y: 4,
          visibility: "visible",
          terrainType: "TERRAIN_COAST",
          biomeType: "BIOME_MARINE",
        },
      ],
    },
  });
  assert.deepEqual(f.details, [
    ["terrain", 6, 4],
    ["terrain lookup", 0],
    ["biome", 6, 4],
    ["biome lookup", 2],
  ]);
  assert.ok(f.plots.length > 0);
  for (const read of f.plots) assert.deepEqual(read, [0, 6, 4]);
  assert.deepEqual(f.calls, []);
});

test("equal visibility totals disclose details only at the coordinate visible now", async () => {
  const f = await withGrid();
  const hidden = { x: 8, y: 4, visibility: "hidden" };
  const counts = async () =>
    (
      await f.ask("mapVisibility", {
        expectedPlayerId: 0,
        bounds: { x: 6, y: 4, width: 3, height: 1 },
      })
    ).evidence.counts;
  assert.deepEqual(await counts(), { visible: 1, revealed: 1, hidden: 1 });
  assert.deepEqual((await f.grid(6, 3)).evidence.plots, [
    { x: 6, y: 4, visibility: "visible", terrainType: "TERRAIN_COAST", biomeType: "BIOME_MARINE" },
    { x: 7, y: 4, visibility: "revealed" },
    hidden,
  ]);
  assert.deepEqual(f.details.splice(0), [
    ["terrain", 6, 4],
    ["terrain lookup", 0],
    ["biome", 6, 4],
    ["biome lookup", 2],
  ]);
  f.statesByPlot.set("6,4", f.states.REVEALED);
  f.statesByPlot.set("7,4", f.states.VISIBLE);
  assert.deepEqual(await counts(), { visible: 1, revealed: 1, hidden: 1 });
  assert.deepEqual((await f.grid(6, 3)).evidence.plots, [
    { x: 6, y: 4, visibility: "revealed" },
    { x: 7, y: 4, visibility: "visible", terrainType: "TERRAIN_HILL", biomeType: "BIOME_PLAINS" },
    hidden,
  ]);
  assert.deepEqual(f.details, [
    ["terrain", 7, 4],
    ["terrain lookup", 1],
    ["biome", 7, 4],
    ["biome lookup", 3],
  ]);
});

test("withheld cells and counts do not require terrain or biome support", async () => {
  const f = await withGrid();
  Reflect.deleteProperty(f.map, "getTerrainType");
  Reflect.deleteProperty(f.sandbox, "GameInfo");
  assert.deepEqual((await f.grid(7, 2)).evidence.plots, [
    { x: 7, y: 4, visibility: "revealed" },
    { x: 8, y: 4, visibility: "hidden" },
  ]);
  assert.deepEqual(await f.grid(), { kind: "refused", reason: "unavailable" });
  assert.equal((await f.ask("mapVisibility", visibility)).kind, "observed");
  assert.deepEqual(f.details, []);
});

test("losing sight during viewer validation or a terrain lookup prevents the next getter", async () => {
  const f = await withGrid();
  const unavailable = { kind: "refused", reason: "unavailable" };
  let heights = 0;
  f.map.getGridHeight = () => {
    if (++heights === 2) f.statesByPlot.set("6,4", f.states.REVEALED);
    return 6;
  };
  assert.deepEqual(await f.grid(), unavailable);
  assert.deepEqual(f.details, []);
  f.statesByPlot.set("6,4", f.states.VISIBLE);
  f.info.Terrains.lookup = () => {
    f.statesByPlot.set("6,4", f.states.HIDDEN);
    return { TerrainType: "TERRAIN_COAST" };
  };
  assert.deepEqual(await f.grid(), unavailable);
  assert.deepEqual(f.details, [["terrain", 6, 4]]);
});

test("resolving the native method cannot grant stale access to terrain or biome", async () => {
  for (const name of ["getTerrainType", "getBiomeType"] as const) {
    const f = await withGrid();
    const original = f.map[name];
    let resolved = false;
    Object.defineProperty(f.map, name, {
      get() {
        resolved = true;
        f.statesByPlot.set("6,4", f.states.HIDDEN);
        return original;
      },
    });
    assert.deepEqual(await f.grid(), { kind: "refused", reason: "unavailable" });
    assert.equal(resolved, true);
    assert.deepEqual(
      f.details,
      name === "getTerrainType"
        ? []
        : [
            ["terrain", 6, 4],
            ["terrain lookup", 0],
          ]
    );
  }
});

test("grid discards the whole sample on incomplete facts or a changed view", async () => {
  const f = await withGrid();
  const unavailable = { kind: "refused", reason: "unavailable" };
  assert.deepEqual(await f.ask("mapGrid", visibility, "old"), { kind: "replaced" });
  assert.deepEqual(await f.grid(8, 2), unavailable);
  f.viewer.localObserverID = 1;
  assert.deepEqual(await f.grid(), unavailable);
  f.viewer.localObserverID = 0;
  assert.deepEqual(f.plots, []);
  f.statesByPlot.set("7,4", 99);
  assert.deepEqual(await f.grid(6, 2), unavailable);
  f.statesByPlot.set("7,4", f.states.VISIBLE);
  const lookup = f.info.Biomes.lookup.bind(f.info.Biomes);
  f.info.Biomes.lookup = (id) => {
    if (id === 3) throw new Error("private lookup detail");
    return lookup(id);
  };
  assert.deepEqual(await f.grid(6, 2), unavailable);
  f.info.Biomes.lookup = () => ({ BiomeType: "" });
  assert.deepEqual(await f.grid(), unavailable);
  for (const change of [
    () => f.statesByPlot.set("6,4", f.states.REVEALED),
    () => f.viewer.localObserverID++,
    () => f.game.turn++,
    () => {
      f.map.getGridWidth = () => 10;
    },
    () => {
      f.sandbox.document = {};
    },
  ]) {
    f.statesByPlot.set("6,4", f.states.VISIBLE);
    f.viewer.localObserverID = 0;
    f.map.getGridWidth = () => 9;
    let changes = 0;
    f.info.Biomes.lookup = (id) => {
      if (id === 3) {
        change();
        changes++;
      }
      return lookup(id);
    };
    assert.deepEqual(await f.grid(6, 2), unavailable);
    assert.equal(changes, 1);
  }
  assert.deepEqual(f.calls, []);
});

test("visibility reads exactly the local player's rectangle and returns counts only", async () => {
  const f = await withMap();
  assert.deepEqual(await f.ask("mapVisibility", visibility), {
    kind: "observed",
    evidence: {
      playerId: 0,
      observerId: 0,
      turn: 41,
      mapSize: { width: 9, height: 6 },
      bounds: visibility.bounds,
      counts: { visible: 2, revealed: 3, hidden: 1 },
    },
  });
  assert.deepEqual(f.plots, [
    [0, 6, 4],
    [0, 7, 4],
    [0, 8, 4],
    [0, 6, 5],
    [0, 7, 5],
    [0, 8, 5],
  ]);
  assert.deepEqual(f.calls, []);
});

test("missing or throwing map bindings leave sibling reads on the same boot intact", async () => {
  const f = await playing();
  const enter = await f.load("game");
  f.setActive(true);
  Object.assign(f.context, { localObserverID: 0 });
  const before = JSON.parse(JSON.stringify(await enter(ping)));
  const unavailable = { kind: "refused", reason: "unavailable" };
  assert.deepEqual(await f.ask("mapVisibility", visibility), unavailable);
  let touched = 0;
  Object.defineProperty(f.sandbox, "GameplayMap", {
    get() {
      touched++;
      throw new Error("map absent");
    },
  });
  // Without a participant there is no reason to read the grid at all.
  assert.deepEqual(await f.ask("mapVisibility", visibility), unavailable);
  assert.equal(touched, 0);
  Object.assign(f.sandbox, {
    Players: { isParticipant: (id: number) => id === 0 },
    PlayerIds: { NO_PLAYER: -1, OBSERVER_ID: 99 },
  });
  assert.deepEqual(await f.ask("mapVisibility", visibility), unavailable);
  assert.deepEqual(JSON.parse(JSON.stringify(await enter(ping))), before);
  assert.equal((await f.ask("turnObserve")).kind, "observed");
  assert.equal(touched, 1);
});

test("stale target, wrong viewer or invalid dimensions cannot query any plot", async () => {
  const f = await withMap();
  const refused = { kind: "refused", reason: "unavailable" };
  const sample = () => f.ask("mapVisibility", visibility);
  assert.deepEqual(await f.ask("mapVisibility", visibility, "old"), { kind: "replaced" });
  assert.deepEqual(await f.ask("mapVisibility", { ...visibility, expectedPlayerId: 1 }), refused);
  assert.deepEqual(
    await f.ask("mapVisibility", {
      ...visibility,
      bounds: { ...visibility.bounds, x: 7 },
    }),
    refused
  );
  f.setActive(false);
  assert.deepEqual(await sample(), refused);
  f.setActive(true);
  f.viewer.localObserverID = 1;
  assert.deepEqual(await sample(), refused);
  f.viewer.localObserverID = 0;
  f.ids.OBSERVER_ID = 0;
  assert.deepEqual(await sample(), refused);
  f.ids.OBSERVER_ID = 99;
  f.autoplay.isActive = true;
  assert.deepEqual(await sample(), refused);
  f.autoplay.isActive = false;
  f.players.isParticipant = () => false;
  assert.deepEqual(await sample(), refused);
  f.players.isParticipant = () => true;
  f.states.HIDDEN = 0;
  assert.deepEqual(await sample(), refused);
  f.states.HIDDEN = 3;
  f.map.getGridHeight = () => Number.NaN;
  assert.deepEqual(await sample(), refused);
  assert.deepEqual(f.plots, []);
});

test("native failures or viewer and turn drift discard the entire sample", async () => {
  const f = await withMap();
  const sample = () => f.ask("mapVisibility", visibility);
  const refused = { kind: "refused", reason: "unavailable" };
  let visited = 0;
  f.map.getRevealedState = () => (++visited === 2 ? 100 : 0);
  assert.deepEqual(await sample(), refused);
  assert.equal(visited, 2);
  f.map.getRevealedState = () => {
    throw new Error("no visibility");
  };
  assert.deepEqual(await sample(), refused);
  f.map.getRevealedState = () => {
    f.viewer.localObserverID = 1;
    return 3;
  };
  assert.deepEqual(await sample(), refused);
  f.viewer.localObserverID = 0;
  f.map.getRevealedState = () => {
    f.game.turn++;
    return 3;
  };
  assert.deepEqual(await sample(), refused);
  f.map.getRevealedState = () => {
    f.sandbox.document = {};
    return 3;
  };
  assert.deepEqual(await sample(), refused);
});

test("turn guards never invoke force, unready or the endgame path", async () => {
  const f = await playing();
  const expected = {
    playerId: 0,
    turn: 41,
    hasSentTurnComplete: false,
    canEndTurn: true,
    canUnreadyTurn: false,
    autoplayActive: false,
    endTurnDisabled: false,
  };
  assert.deepEqual(await f.ask("turnObserve"), { kind: "observed", evidence: expected });
  const send = (change = {}) => f.ask("turnSend", { expected: { ...expected, ...change } });
  assert.deepEqual(await send(), { kind: "refused", reason: "unavailable" });
  f.component.canUnreadyTurn = () => true;
  assert.equal((await send()).reason, "changed");
  assert.equal((await send({ canUnreadyTurn: true })).reason, "blocked");
  f.component.canUnreadyTurn = () => false;
  f.setDisabled(true);
  assert.equal((await send({ endTurnDisabled: true })).reason, "blocked");
  f.setDisabled(false);
  f.autoplay.isActive = true;
  assert.equal((await send({ autoplayActive: true })).reason, "blocked");
  Reflect.deleteProperty(f.autoplay, "isActive");
  assert.equal((await f.ask("turnObserve")).reason, "unavailable");
  assert.deepEqual(f.calls, []);
});

test("autoplay rechecks the exact target and every explicit operand before activation", async () => {
  const f = await playing();
  const { evidence: expected } = await f.ask("autoplayObserve");
  assert.deepEqual(expected, {
    playerId: 0,
    turn: 41,
    isActive: false,
    turns: 20,
    isPaused: false,
    isPausedOrPending: false,
    observeAsPlayer: 0,
    returnAsPlayer: 0,
  });
  const options = { turns: 1, pause: false, observeAsPlayer: 2, returnAsPlayer: 0 };
  const input = { expected, options };
  assert.deepEqual(await f.ask("autoplayStart", input, "other"), { kind: "replaced" });
  f.game.turn++;
  assert.equal((await f.ask("autoplayStart", input)).reason, "changed");
  f.game.turn--;
  assert.deepEqual(f.calls, []);
  const receipt = await f.ask("autoplayStart", input);
  assert.equal(receipt.kind, "dispatched");
  assert.deepEqual(f.calls, [
    ["turns", 1],
    ["observe", 2],
    ["return", 0],
    ["pause", false],
    ["active", true],
  ]);
  assert.equal((await f.ask("autoplayStart", input)).reason, "changed");
  const active = (await f.ask("autoplayObserve")).evidence;
  assert.equal((await f.ask("autoplayStart", { expected: active, options: {} })).reason, "blocked");
  assert.equal(
    (await f.ask("autoplayStop", { expected: active, options: { returnAsPlayer: 0 } })).kind,
    "dispatched"
  );
  assert.deepEqual(f.calls.slice(5), [
    ["return", 0],
    ["active", false],
  ]);
  const stopped = (await f.ask("autoplayObserve")).evidence;
  assert.equal(
    (await f.ask("autoplayConfigure", { expected: stopped, options: { pause: true } })).kind,
    "dispatched"
  );
  assert.deepEqual(f.calls.slice(7), [["pause", true]]);
});

test("unreadable and partially applied settings never become successful activation", async () => {
  const f = await playing();
  const { evidence: expected } = await f.ask("autoplayObserve");
  const input = { expected, options: { turns: 1, pause: false } };
  const activate = () => f.ask("autoplayStart", input);
  const pause = f.autoplay.setPause;
  Reflect.deleteProperty(f.autoplay, "setPause");
  assert.equal((await activate()).reason, "unavailable");
  assert.deepEqual(f.calls, []);
  f.autoplay.setPause = pause;
  f.autoplay.setTurns = (value) => {
    f.calls.push(["ignored", value]);
  };
  assert.deepEqual(await activate(), {
    kind: "partial",
    reason: "changed",
    before: expected,
    observed: expected,
    applied: [{ field: "turns", value: 1 }],
  });
  f.autoplay.setTurns = () => {
    throw new Error("private");
  };
  assert.deepEqual(await activate(), {
    kind: "indeterminate",
    before: expected,
    applied: [],
    attempted: { field: "turns", value: 1 },
  });
  f.autoplay.setTurns = () => {
    Reflect.deleteProperty(f.autoplay, "turns");
  };
  assert.deepEqual(await activate(), {
    kind: "partial",
    before: expected,
    reason: "unavailable",
    observed: null,
    applied: [{ field: "turns", value: 1 }],
  });
  assert.equal((await activate()).reason, "unavailable");
  assert.equal((await f.ask("autoplayObserve")).reason, "unavailable");
  assert.deepEqual(f.calls, [["ignored", 1]]);
});

test("document replacement after admission prevents any native mutation", async () => {
  const f = await playing();
  const { evidence: expected } = await f.ask("autoplayObserve");
  const pending = f.ask("autoplayStart", { expected, options: { turns: 1 } });
  f.sandbox.document = {};
  await assert.rejects(pending, /No qualified Controller reply/);
  assert.deepEqual(f.calls, []);
});

test("a one-turn activation retains the inactive readback even after consumption or a throw", async () => {
  for (const throws of [false, true]) {
    const f = await playing();
    const { evidence: expected } = await f.ask("autoplayObserve");
    f.autoplay.setActive = (value) => {
      f.autoplay.isActive = value;
      f.autoplay.turns = 0;
      if (throws) throw new Error("changed before throwing");
    };
    const start = await f.ask("autoplayStart", { expected, options: { turns: 1 } });
    assert.equal(start.kind, throws ? "indeterminate" : "dispatched");
    assert.deepEqual(start.preActivation, { ...expected, turns: 1 });
    if (throws) assert.deepEqual(start.attempted, { field: "active", value: true });
    assert.equal((await f.ask("autoplayObserve")).evidence.turns, 0);
  }
});

for (const replacement of ["document", "receiver"]) {
  for (const phase of ["first setting", "activation"]) {
    test(`autoplay checks the ${replacement} after the final getter before ${phase}`, async () => {
      const f = await playing();
      const { evidence: expected } = await f.ask("autoplayObserve");
      const copy = { ...f.autoplay };
      let planned = false;
      let replaced = false;
      // Arm only after the router's initial evidence read, when the setter is bound.
      Object.defineProperty(f.autoplay, "setActive", {
        get() {
          planned = true;
          return copy.setActive;
        },
      });
      Object.defineProperty(f.autoplay, "returnAsPlayer", {
        get() {
          if (planned && !replaced && (phase === "first setting" || f.autoplay.turns === 1)) {
            replaced = true;
            if (replacement === "document") f.sandbox.document = {};
            else f.sandbox.Autoplay = { ...copy, turns: f.autoplay.turns };
          }
          return copy.returnAsPlayer;
        },
      });
      const result = await f.ask("autoplayStart", { expected, options: { turns: 1 } });
      assert.equal(replaced, true);
      if (phase === "first setting") {
        assert.deepEqual(f.calls, []);
        assert.deepEqual(result, { kind: "refused", reason: "unavailable" });
      } else {
        assert.deepEqual(f.calls, [["turns", 1]]);
        assert.deepEqual(result, {
          kind: "partial",
          before: expected,
          applied: [{ field: "turns", value: 1 }],
          reason: "unavailable",
          observed: null,
        });
      }
    });
  }
}

test("unknown asynchronous setters and a replacement during setup cannot activate", async () => {
  const f = await playing();
  const { evidence: expected } = await f.ask("autoplayObserve");
  const request = { expected, options: { turns: 1 } };
  f.autoplay.setTurns = () => Promise.resolve();
  assert.deepEqual(await f.ask("autoplayStart", request), {
    kind: "indeterminate",
    before: expected,
    applied: [],
    attempted: { field: "turns", value: 1 },
  });
  f.autoplay.setTurns = () => {
    f.sandbox.document = {};
  };
  assert.deepEqual(await f.ask("autoplayStart", request), {
    kind: "partial",
    before: expected,
    applied: [{ field: "turns", value: 1 }],
    reason: "unavailable",
    observed: null,
  });
  assert.deepEqual(f.calls, []);
});

test("explicit entity requests refuse missing, foreign or substituted entities", async () => {
  const f = await playing();
  const first = { owner: 0, id: 1, type: 2 };
  const selected = { owner: 0, id: 2, type: 2 };
  const city = { owner: 0, id: 3, type: 1 };
  const reads: number[] = [];
  const player = {
    getHeadSelectedUnit: () => selected,
    getFirstReadyUnit: () => first,
    getHeadSelectedCity: () => city,
  };
  Object.assign(f.sandbox, {
    UI: { Player: player },
    Units: {
      get(id: typeof first) {
        reads.push(id.id);
        return {
          id: id.id === 1 ? first : selected,
          type: 2,
          location: { x: 0, y: 1 },
          Health: { damage: 0 },
          Movement: { movementMovesRemaining: 0 },
        };
      },
    },
    Cities: {
      get() {
        return { id: city, name: "City", population: 7, isTown: false };
      },
    },
    GameInfo: { Units: { lookup: () => ({ UnitType: "UNIT_FIXTURE" }) } },
  });
  const selectedUnit = await f.ask("unitReady", { radius: 3, maxOperations: 1 });
  assert.deepEqual(selectedUnit.evidence, {
    playerId: 0,
    turn: 41,
    truncated: true,
    unitId: selected,
    unit: { typeName: "UNIT_FIXTURE", location: { x: 0, y: 1 }, damage: 0, movesRemaining: 0 },
    legalOperations: null,
    promotionReadiness: null,
    nearby: null,
  });
  assert.deepEqual((await f.ask("unitReady", { unitId: first })).evidence.unitId, first);
  assert.equal(
    (await f.ask("unitReady", { unitId: { ...first, owner: 1 } })).reason,
    "unavailable"
  );
  assert.equal((await f.ask("unitReady", { unitId: { ...first, id: 999 } })).reason, "unavailable");
  assert.equal((await f.ask("unitReady", { unitId: { ...first, type: 3 } })).reason, "unavailable");
  assert.deepEqual(reads, [2, 1, 999, 1]);
  const own = await f.ask("cityReady", { cityId: city });
  assert.deepEqual(own.evidence, {
    playerId: 0,
    turn: 41,
    truncated: true,
    cityId: city,
    city: { name: "City", population: 7, isTown: false, location: null },
    legalOperations: null,
    productionCandidates: null,
    townFocusOptions: null,
    populationPlacement: null,
  });
  assert.equal((await f.ask("cityReady", { cityId: { ...city, id: 55 } })).reason, "unavailable");
  await assert.rejects(f.ask("unitReady", { radius: 6 }));
  await assert.rejects(f.ask("cityReady", { maxOperations: 257 }));
  await assert.rejects(f.ask("unitReady", { requestId: "other" }));
  assert.deepEqual(f.calls, []);
});

async function withBlockingCity() {
  const f = await playing();
  const target = { owner: 0, id: 3, type: 1 };
  const city = { id: { ...target }, owner: 0, name: "Town", isTown: true };
  const blocker = { owner: 0, id: 40, type: 20 };
  const native = {
    selection: { owner: -1, id: -1, type: 0 } as unknown,
    kind: 5,
    notification: { Target: target as unknown },
    onLookup: (): void => undefined,
  };
  const reads: unknown[] = [];
  const player = {
    getHeadSelectedCity() {
      reads.push("head");
      return native.selection;
    },
    selectCity: () => f.calls.push("select"),
    lookAtID: () => f.calls.push("focus"),
  };
  const api = {
    getEndTurnBlockingType(owner: number) {
      reads.push(["kind", owner]);
      return native.kind;
    },
    findEndTurnBlocking(owner: number, kind: number) {
      reads.push(["blocker", owner, kind]);
      return blocker;
    },
    find(id: unknown) {
      reads.push(["find", id]);
      return native.notification;
    },
    activate: () => f.calls.push("activate"),
    dismiss: () => f.calls.push("dismiss"),
  };
  Object.assign(f.game, { Notifications: api });
  Object.assign(f.sandbox, {
    UI: { Player: player },
    EndTurnBlockingTypes: { NONE: 0 },
    Cities: {
      get(id: unknown) {
        reads.push(["city", id]);
        native.onLookup();
        return city;
      },
    },
  });
  return { ...f, target, city, blocker, native, player, api, readsLog: reads };
}

test("city readiness prefers an explicit request, then selection, then an owned blocker", async () => {
  const f = await withBlockingCity();
  const { target, blocker, native, readsLog } = f;
  native.selection = { ...target, id: 7 };
  assert.deepEqual((await f.ask("cityReady", { cityId: target })).evidence.cityId, target);
  assert.deepEqual(JSON.parse(JSON.stringify(readsLog.splice(0))), [["city", target]]);
  native.selection = target;
  assert.deepEqual((await f.ask("cityReady")).evidence.cityId, target);
  assert.deepEqual(JSON.parse(JSON.stringify(readsLog.splice(0))), [
    "head",
    ["city", target],
    "head",
  ]);
  for (const selection of [null, { owner: -1, id: -1, type: 0 }]) {
    native.selection = selection;
    const read = await f.ask("cityReady");
    assert.deepEqual(read, {
      kind: "observed",
      evidence: {
        playerId: 0,
        turn: 41,
        cityId: target,
        truncated: true,
        city: { name: "Town", isTown: true, location: null, population: null },
        legalOperations: null,
        productionCandidates: null,
        townFocusOptions: null,
        populationPlacement: null,
      },
    });
    const resolve = ["head", ["kind", 0], ["blocker", 0, native.kind], ["find", blocker]];
    assert.deepEqual(JSON.parse(JSON.stringify(readsLog.splice(0))), [
      ...resolve,
      ["city", target],
      ...resolve,
    ]);
  }
  assert.deepEqual(f.calls, []);
});

test("a failed city request or selection never silently substitutes the blocker", async () => {
  const f = await withBlockingCity();
  const unavailable = { kind: "refused", reason: "unavailable" };
  const stale = { ...f.target, id: 45 };
  assert.deepEqual(await f.ask("cityReady", {}, "old"), { kind: "replaced" });
  assert.deepEqual(await f.ask("cityReady", { cityId: stale }), unavailable);
  f.native.selection = stale;
  assert.deepEqual(await f.ask("cityReady"), unavailable);
  for (const selection of [
    undefined,
    { owner: -1, id: 3, type: 0 },
    { owner: 0, id: 3 },
    { ...f.target, owner: 1 },
    { ...f.target, type: 4 },
  ]) {
    f.native.selection = selection;
    assert.deepEqual(await f.ask("cityReady"), unavailable);
  }
  f.player.getHeadSelectedCity = () => {
    throw new Error("selection missing");
  };
  assert.deepEqual(await f.ask("cityReady"), unavailable);
  Reflect.deleteProperty(f.player, "getHeadSelectedCity");
  assert.deepEqual(await f.ask("cityReady"), unavailable);
  assert.equal(
    f.readsLog.some((item) => Array.isArray(item) && item[0] === "kind"),
    false
  );
  assert.deepEqual(f.calls, []);
});

test("a blocker cannot resolve a city by numeric ID alone", async () => {
  const f = await withBlockingCity();
  const unavailable = { kind: "refused", reason: "unavailable" };
  f.native.kind = 0;
  assert.deepEqual(await f.ask("cityReady"), unavailable);
  f.native.kind = 5;
  f.blocker.owner = 1;
  assert.deepEqual(await f.ask("cityReady"), unavailable);
  f.blocker.owner = 0;
  for (const target of [
    undefined,
    { owner: 0, id: 3 },
    { ...f.target, owner: 1 },
    { ...f.target, type: 4 },
    { ...f.target, type: 26 },
  ]) {
    f.native.notification.Target = target;
    assert.deepEqual(await f.ask("cityReady"), unavailable);
  }
  assert.equal(
    f.readsLog.some((item) => Array.isArray(item) && item[0] === "city"),
    false
  );
  f.native.notification.Target = f.target;
  f.city.owner = 1;
  assert.deepEqual(await f.ask("cityReady"), unavailable);
  f.city.owner = 0;
  for (const key of ["owner", "id", "type"] as const) {
    f.city.id[key]++;
    assert.deepEqual(await f.ask("cityReady"), unavailable);
    f.city.id[key]--;
  }
  Reflect.deleteProperty(f.api, "findEndTurnBlocking");
  assert.deepEqual(await f.ask("cityReady"), unavailable);
  assert.deepEqual(f.calls, []);
});

test("same-turn replacement of the blocker, target or selection invalidates a city read", async () => {
  const f = await withBlockingCity();
  for (const change of [
    () => f.native.kind++,
    () => f.blocker.id++,
    () => {
      f.blocker.type = 10;
    },
    () => f.target.id++,
    () => {
      f.native.selection = { ...f.target };
    },
    () => f.game.turn++,
    () => f.context.localPlayerID++,
    () => {
      f.sandbox.document = {};
    },
  ]) {
    f.native.selection = null;
    f.target.id = 3;
    f.context.localPlayerID = 0;
    let changes = 0;
    f.native.onLookup = () => {
      change();
      changes++;
    };
    assert.deepEqual(await f.ask("cityReady"), { kind: "refused", reason: "unavailable" });
    assert.equal(changes, 1, "the city lookup must exercise this change exactly once");
  }
  assert.deepEqual(f.calls, []);
});

test("the last blocker lookup cannot carry the same target into a new turn", async () => {
  const f = await withBlockingCity();
  let finds = 0;
  f.api.find = () => {
    if (++finds === 2) f.game.turn++;
    return f.native.notification;
  };
  assert.deepEqual(await f.ask("cityReady"), { kind: "refused", reason: "unavailable" });
  assert.equal(finds, 2);
  assert.deepEqual(f.calls, []);
});

test("notifications preserve an out-of-window blocker, limits and unknowns", async () => {
  const f = await playing();
  const first = { owner: 0, id: 10 };
  const blocking = { owner: 0, id: 11 };
  const query = { maxNotifications: 1 };
  const notifications = {
    getIdsForPlayer(playerId: number, filter: number) {
      assert.equal(playerId, 0);
      assert.equal(filter, 3);
      return [first, blocking];
    },
    getEndTurnBlockingType() {
      return 5;
    },
    findEndTurnBlocking() {
      return blocking;
    },
    find() {
      return { Summary: "Fixture", CanUserDismiss: false };
    },
    getType() {
      return 12;
    },
    getTypeName() {
      return "NOTICE";
    },
  };
  Object.assign(f.game, { Notifications: notifications, turnDate: "stale" });
  assert.equal((await f.ask("notificationsObserve", query)).reason, "unavailable");
  Object.assign(f.sandbox, {
    EndTurnBlockingTypes: { NONE: 0 },
    IgnoreNotificationType: { DISMISSED: 3 },
  });
  const observe = () => f.ask("notificationsObserve", query);
  assert.equal((await observe()).evidence.turnDate, null);
  Object.assign(f.game, {
    getTurnDate(...args: unknown[]) {
      assert.equal(this, f.game);
      assert.deepEqual(args, []);
      return "1000 BCE";
    },
  });
  const { evidence } = await observe();
  assert.equal(evidence.turnDate, "1000 BCE");
  assert.equal(evidence.truncated, true);
  assert.deepEqual(evidence.blockingNotificationId, blocking);
  assert.deepEqual(evidence.notifications, [
    {
      notificationId: blocking,
      typeName: "NOTICE",
      summary: "Fixture",
      message: null,
      canUserDismiss: false,
      isEndTurnBlocking: true,
      target: null,
    },
  ]);
  assert.equal(evidence.firstReadyUnitId, null);
  assert.equal(evidence.turn, 41);
  assert.equal(evidence.playerId, 0);
  assert.equal(
    (await f.ask("notificationsObserve", { maxNotifications: 2 })).evidence.truncated,
    false
  );
  await assert.rejects(f.ask("notificationsObserve", { maxNotifications: 101 }));
  await assert.rejects(f.ask("notificationsObserve", { maxNotifications: 0 }));
  Object.assign(f.game, { getTurnDate: () => 1000 });
  assert.equal((await observe()).evidence.turnDate, null);
  Object.assign(f.game, {
    getTurnDate() {
      throw new Error("private date detail");
    },
  });
  assert.deepEqual(await observe(), { kind: "refused", reason: "unavailable" });
  Object.assign(f.game, {
    getTurnDate() {
      f.game.turn++;
      return "later";
    },
  });
  assert.deepEqual(await observe(), { kind: "refused", reason: "unavailable" });
  Reflect.deleteProperty(f.game, "getTurnDate");
  Reflect.deleteProperty(notifications, "findEndTurnBlocking");
  assert.equal((await f.ask("notificationsObserve", query)).reason, "unavailable");
  assert.deepEqual(f.calls, []);
});

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

test("synchronous Tuner reads collect one completed activation only in its own document", async () => {
  const f = setup();
  const enter = await f.load("game");
  const { boot } = JSON.parse(JSON.stringify(await enter(ping)));
  const request = {
    operation: "game.autoplayStart",
    version: 1,
    requestId: "start",
    realm: "game",
    expectedBoot: boot,
    input: {
      expected: {
        turn: 41,
        playerId: 0,
        isActive: false,
        turns: 20,
        isPaused: false,
        isPausedOrPending: false,
        observeAsPlayer: 0,
        returnAsPlayer: 0,
      },
      options: { turns: 1, pause: false },
    },
  };
  const submission = { token: crypto.randomUUID(), request };
  const ticket = JSON.parse(enter.begin(submission));
  assert.deepEqual(ticket, {
    token: submission.token,
    requestId: "start",
    operation: request.operation,
    realm: "game",
    boot,
  });
  assert.throws(() => enter.begin(submission));
  assert.deepEqual(JSON.parse(enter.take(ticket)), { ticket, status: "pending" });
  await settle();
  for (const change of [
    { token: crypto.randomUUID() },
    { requestId: "x" },
    { realm: "shell" },
    { boot: "other" },
    { operation: "game.turnSend" },
    { extra: true },
  ]) {
    assert.deepEqual(JSON.parse(enter.take({ ...ticket, ...change })), { status: "missing" });
  }
  const ready = JSON.parse(enter.take(ticket));
  assert.deepEqual(ready.ticket, ticket);
  assert.equal(ready.status, "ready");
  assert.equal(ready.reply.result.kind, "dispatched");
  assert.equal(ready.reply.boot, boot);
  assert.equal(ready.reply.requestId, "start");
  assert.deepEqual(JSON.parse(enter.take(ticket)), { status: "missing" });
  assert.throws(() => enter.begin(submission));
  assert.deepEqual(f.calls, [
    ["turns", 1],
    ["pause", false],
    ["active", true],
  ]);
});

test("wrong-realm discovery returns synchronously without reserving a ticket", async () => {
  for (const realm of ["shell", "game"] as const) {
    const f = setup();
    const enter = await f.load(realm);
    const request = { ...ping, realm: realm === "shell" ? "game" : "shell" };
    const token = crypto.randomUUID();
    const refusal = JSON.parse(enter.begin({ token, request }));
    assert.deepEqual(refusal, {
      token,
      operation: ping.operation,
      requestId: ping.requestId,
      realm: request.realm,
      status: "unavailable",
    });
    const pinned = {
      version: 1,
      requestId: ping.requestId,
      realm: request.realm,
      expectedBoot: "A",
    };
    assert.throws(() => enter.begin({ token, request: { ...pinned, operation: ping.operation } }));
    assert.throws(() => enter.begin({ token, request: { ...request, expectedBoot: "A" } }));
    assert.throws(() =>
      enter.begin({
        token,
        request: {
          ...pinned,
          operation: realm === "shell" ? "game.turnObserve" : "shell.mapSelection",
          input: {},
        },
      })
    );
    assert.deepEqual(f.calls, []);
    assert.equal(f.reads(), 0);
    // The same token is still free. Once admitted it must fail the duplicate guard even for discovery.
    const ticket = JSON.parse(enter.begin({ token, request: { ...ping, realm } }));
    assert.equal(ticket.realm, realm);
    assert.throws(() => enter.begin({ token, request }));
    await settle();
    assert.equal(JSON.parse(enter.take(ticket)).status, "ready");
  }
});

test("a replaced document can neither publish nor retrieve the original completion", async () => {
  const f = setup();
  const enter = await f.load("shell");
  const submission = { token: crypto.randomUUID(), request: { ...ping, realm: "shell" } };
  const ticket = JSON.parse(enter.begin(submission));
  f.sandbox.document = {};
  const next = await f.load("shell");
  await settle();
  assert.throws(() => enter.begin({ ...submission, token: crypto.randomUUID() }));
  assert.throws(() => enter.begin({ token: crypto.randomUUID(), request: ping }));
  for (const owner of [enter, next])
    assert.deepEqual(JSON.parse(owner.take(ticket)), { status: "missing" });
  const current = JSON.parse(next.begin({ ...submission, token: crypto.randomUUID() }));
  assert.notEqual(current.boot, ticket.boot);
  await settle();
  const result = JSON.parse(next.take(current));
  assert.deepEqual(result.reply.result, { kind: "shell" });
  assert.equal(result.reply.boot, current.boot);
});

test("expired replies cannot surface late and abandoned slots are bounded without timers", async () => {
  const f = setup();
  const enter = await f.load("shell");
  let now = 0;
  f.sandbox.Date = { now: () => now };
  const submit = () =>
    JSON.parse(enter.begin({ token: crypto.randomUUID(), request: { ...ping, realm: "shell" } }));
  const ticket = submit();
  for (let i = 1; i < 128; i++) submit();
  assert.throws(submit);
  assert.throws(() => enter.begin({ token: crypto.randomUUID(), request: ping }));
  now += 5000;
  await settle();
  assert.deepEqual(JSON.parse(enter.take(ticket)), { status: "expired" });
  const fresh = submit();
  await settle();
  assert.equal(JSON.parse(enter.take(fresh)).status, "ready");
  assert.deepEqual(JSON.parse(enter.take(ticket)), { status: "missing" });
});

test("a scheduled sweep discards an abandoned reply without another submission", async () => {
  const f = setup();
  const enter = await f.load("game");
  const expire: (() => void)[] = [];
  f.sandbox.setTimeout = (callback: () => void, ms: number) => {
    assert.equal(ms, 5000);
    expire.push(callback);
  };
  const ticket = JSON.parse(enter.begin({ token: crypto.randomUUID(), request: ping }));
  await settle();
  assert.equal(f.reads(), 1);
  assert.equal(expire.length, 1);
  expire[0]();
  assert.deepEqual(JSON.parse(enter.take(ticket)), { status: "missing" });
});

const river = "{swooper-maps}/maps/river-trial.js";

async function exitShell(response: () => unknown = () => Promise.resolve()) {
  const f = setup();
  const flags = new Set<string>();
  const movie = { children: { length: 0 } };
  const menu = {
    tagName: "MAIN-MENU",
    maybeComponent: {
      mainMenuActivated: true,
      inSubScreen: false,
      canPerformInputs: () => f.calls.push("skip intro"),
    },
    getAttribute: (name: string) => (flags.has(name) ? "true" : null),
    classList: { contains: (name: string) => flags.has(name) },
    querySelector: (name: string) => {
      if (name === ".movie-container") return movie;
      if (name === "#MainMenuSlot") return { classList: { contains: () => flags.has("shroud") } };
      return null;
    },
  };
  const ui = {
    isInShell: () => true,
    isInGame: () => false,
    isInLoading: () => false,
    canExitToDesktop: () => true,
  };
  const engine = {
    isAttached: true,
    call(...args: unknown[]) {
      assert.equal(this, engine);
      f.calls.push(args);
      return response();
    },
  };
  Object.assign(f.manager, { getCurrentTarget: () => menu });
  Object.assign(f.sandbox, { UI: ui, engine, setTimeout, clearTimeout });
  const enter = await f.load("shell");
  const { boot } = JSON.parse(JSON.stringify(await enter({ ...ping, realm: "shell" })));
  const request = {
    version: 1,
    realm: "shell",
    operation: "shell.exitToDesktop",
    requestId: "exit",
    expectedBoot: boot,
    input: {},
  };
  const send = async (change = {}) =>
    JSON.parse(JSON.stringify(await enter({ ...request, ...change }))).result;
  return { ...f, menu, flags, movie, ui, engine, send };
}

test("passive shell reads share the foreground predicate without checking or consuming Exit", async () => {
  const f = await exitShell();
  const read = () => f.send({ operation: "shell.sessionObserve" });
  const ready = { foregroundMainMenu: true, interactiveMainMenu: true, inLoading: false };
  const blocked = { ...ready, interactiveMainMenu: false };
  f.ui.canExitToDesktop = () => {
    f.calls.push("capability");
    return false;
  };
  assert.deepEqual((await read()).evidence, ready);
  f.movie.children.length = 1;
  assert.deepEqual((await read()).evidence, blocked);
  f.movie.children.length = 0;
  f.menu.maybeComponent.inSubScreen = true;
  assert.deepEqual((await read()).evidence, blocked);
  f.menu.maybeComponent.inSubScreen = false;
  f.flags.add("shroud");
  assert.deepEqual((await read()).evidence, blocked);
  f.flags.clear();
  f.ui.isInLoading = () => true;
  assert.deepEqual((await read()).evidence, { ...blocked, inLoading: true });
  f.ui.isInLoading = () => false;
  f.menu.tagName = "SCREEN-OPTIONS";
  assert.deepEqual((await read()).evidence, { ...blocked, foregroundMainMenu: false });
  f.menu.tagName = "MAIN-MENU";
  assert.deepEqual((await read()).evidence, ready);
  assert.deepEqual(f.calls, []);
  f.ui.canExitToDesktop = () => true;
  assert.deepEqual(await f.send(), { kind: "dispatched" });
  assert.deepEqual(f.calls, [["exitToDesktop"]]);
});

test("shell status keeps partial evidence without joining changed roots or documents", async () => {
  const f = await exitShell();
  const read = () => f.send({ operation: "shell.sessionObserve" });
  Object.assign(f.menu, { maybeComponent: undefined });
  assert.deepEqual((await read()).evidence, { foregroundMainMenu: true, inLoading: false });
  Object.assign(f.manager, { getCurrentTarget: () => ({ ...f.menu }) });
  assert.deepEqual((await read()).evidence, { inLoading: false });
  Object.assign(f.manager, { getCurrentTarget: () => undefined });
  assert.deepEqual((await read()).evidence, { inLoading: false });
  delete f.sandbox.UI;
  assert.deepEqual(await read(), summaryUnavailable);
  Object.assign(f.manager, {
    getCurrentTarget: () => {
      f.sandbox.document = {};
      return f.menu;
    },
  });
  assert.deepEqual(await read(), summaryUnavailable);
  assert.deepEqual(f.calls, []);
});

test("desktop exit submits only the fixed command once for a current shell", async () => {
  const f = await exitShell();
  assert.deepEqual(await f.send({ expectedBoot: "stale" }), { kind: "replaced" });
  await assert.rejects(f.send({ realm: "game" }));
  await assert.rejects(f.send({ input: { force: true } }));
  assert.deepEqual(f.calls, []);
  const replies = await Promise.all([f.send(), f.send()]);
  assert.deepEqual(replies.map((r) => r.kind).sort(), ["dispatched", "indeterminate"]);
  assert.deepEqual(await f.send({ requestId: "another" }), summaryUnavailable);
  assert.deepEqual(f.calls, [["exitToDesktop"]]);
  assert.equal(f.reads(), 0);
});

test("an interactive shell after acknowledged Exit remains observable without rearming Exit", async () => {
  const f = await exitShell();
  const timers = new Map<number, () => void>();
  const handlers = new Map<string, () => void>();
  let next = 0;
  f.sandbox.setTimeout = (callback: () => void) => {
    timers.set(++next, callback);
    return next;
  };
  f.sandbox.clearTimeout = (id: number) => timers.delete(id);
  Object.assign(f.engine, {
    on: (event: string, fn: () => void) => handlers.set(event, fn),
    off: (event: string) => handlers.delete(event),
  });

  assert.deepEqual(await f.send(), { kind: "dispatched" });
  const read = (requestId: string) => f.send({ operation: "shell.sessionObserve", requestId });
  const ready = { foregroundMainMenu: true, interactiveMainMenu: true, inLoading: false };
  assert.deepEqual((await read("after")).evidence, ready);
  f.flags.add("shroud");
  assert.deepEqual((await read("covered")).evidence, { ...ready, interactiveMainMenu: false });
  f.flags.clear();
  assert.deepEqual((await read("back")).evidence, ready);

  assert.deepEqual(await f.send(), { kind: "indeterminate" });
  assert.deepEqual(await f.send({ requestId: "fresh" }), summaryUnavailable);
  assert.equal(timers.size, 0);
  assert.deepEqual([...handlers.keys()], []);
  assert.deepEqual(f.calls, [["exitToDesktop"]]);
});

test("desktop exit requires the foreground interactive menu at the native boundary", async () => {
  type Shell = Awaited<ReturnType<typeof exitShell>>;
  const changes: ((s: Shell) => void)[] = [
    ...["disabled", "hidden", "create", "shroud"].map((flag) => (s: Shell) => s.flags.add(flag)),
    (s) => {
      s.menu.tagName = "SCREEN-OPTIONS";
    },
    (s) => {
      s.menu.maybeComponent.mainMenuActivated = false;
    },
    (s) => {
      s.menu.maybeComponent.inSubScreen = true;
    },
    (s) => {
      s.movie.children.length = 1;
    },
    (s) => {
      s.ui.canExitToDesktop = () => false;
    },
    (s) => {
      s.ui.isInShell = () => false;
    },
    (s) => {
      s.ui.isInGame = () => true;
    },
    (s) => {
      s.ui.isInLoading = () => true;
    },
    (s) => {
      s.engine.isAttached = false;
    },
    (s) => Object.assign(s.manager, { getCurrentTarget: () => ({ ...s.menu }) }),
    (s) => Object.assign(s.manager, { getCurrentTarget: undefined }),
    (s) => Object.assign(s.ui, { canExitToDesktop: undefined }),
    (s) => {
      s.ui.canExitToDesktop = () => {
        s.sandbox.document = {};
        return true;
      };
    },
  ];
  for (const change of changes) {
    const f = await exitShell();
    change(f);
    assert.deepEqual(await f.send(), summaryUnavailable);
    assert.deepEqual(f.calls, []);
  }
});

test("neither close command invokes an arbitrary thenable returned by the bridge", async () => {
  let invoked = 0;
  const reply = () => ({
    then(resolve: (value: boolean) => void) {
      invoked++;
      resolve(true);
    },
  });
  const shell = await exitShell(reply);
  const game = await reviewedGame(reply);
  const { evidence } = await game.observe();
  assert.deepEqual(await shell.send(), { kind: "indeterminate" });
  assert.deepEqual(await game.send(evidence), { kind: "indeterminate" });
  assert.equal(invoked, 0);
  assert.deepEqual(shell.calls, [["exitToDesktop"]]);
  assert.deepEqual(game.calls, ["menu"]);
});

test("close observation releases timer zero on both reply and expiry", async () => {
  for (const expires of [false, true]) {
    const shell = await exitShell(() => (expires ? new Promise(() => {}) : Promise.resolve()));
    const cancelled: number[] = [];
    shell.sandbox.setTimeout = (expire: () => void) => {
      if (expires) queueMicrotask(expire);
      return 0;
    };
    shell.sandbox.clearTimeout = (id: number) => cancelled.push(id);
    assert.deepEqual(await shell.send(), { kind: expires ? "indeterminate" : "dispatched" });
    assert.deepEqual(cancelled, [0]);
    assert.deepEqual(shell.calls, [["exitToDesktop"]]);
  }
});

test("desktop exit observes only a bounded native reply without inferring process closure", async () => {
  const unknown = { kind: "indeterminate" };
  for (const [response, expected] of [
    [() => Promise.resolve(true), { kind: "dispatched", returned: true }],
    [() => Promise.resolve(false), unknown],
    [() => Promise.reject(new Error("handler missing")), unknown],
    [
      () => {
        throw new Error("after submission");
      },
      unknown,
    ],
    [() => new Promise(() => {}), unknown],
    [() => undefined, unknown],
  ] as const) {
    const f = await exitShell(response);
    assert.deepEqual(await f.send(), expected);
    assert.deepEqual(await f.send(), unknown);
    assert.deepEqual(f.calls, [["exitToDesktop"]]);
  }
  const f = await exitShell(() => {
    f.sandbox.document = {};
    return Promise.resolve(true);
  });
  assert.deepEqual(await f.send(), unknown);
  assert.deepEqual(f.calls, [["exitToDesktop"]]);
});

async function configuredShell() {
  const f = setup();
  const enter = await f.load("shell");
  const { boot } = JSON.parse(JSON.stringify(await enter({ ...ping, realm: "shell" })));
  const rows = Array.from({ length: 21 }, (_, i) => ({
    Domain: "StandardMaps",
    WorldBuilderOnly: false,
    File: i === 0 ? river : "other-" + i,
  }));
  const selected = { value: river, invalidReason: 0 };
  const parameter = {
    value: selected,
    invalidReason: 0,
    domain: { possibleValues: [{ value: river, invalidReason: 0 }] },
  };
  const map = { script: river };
  const config = {
    getMap() {
      assert.equal(this, config);
      return map;
    },
  };
  const setupState = {
    currentRevision: 7,
    findGameParameter(name: string) {
      assert.equal(this, setupState);
      assert.equal(name, "Map");
      return parameter;
    },
  };
  let reads = 0;
  let changes = 14906;
  let onQuery: () => void = () => {};
  const database = {
    changes(name: string) {
      assert.equal(this, database);
      assert.equal(name, "config");
      return changes;
    },
    query(name: string, sql: string): unknown {
      assert.equal(this, database);
      assert.equal(name, "config");
      assert.equal(sql, "SELECT Domain, File, WorldBuilderOnly FROM Maps");
      reads++;
      onQuery();
      return rows;
    },
  };
  const ui = { isInShell: () => true, isInGame: () => false, isInLoading: () => false };
  Object.assign(f.sandbox, {
    UI: ui,
    Configuration: config,
    GameSetup: setupState,
    GameSetupDomainValueInvalidReason: { Valid: 0 },
    Database: database,
    Modding: { getActiveMods: () => [] },
  });
  const request = {
    version: 1,
    realm: "shell",
    operation: "shell.mapSelection",
    requestId: "selection",
    expectedBoot: boot,
    input: {},
  };
  const ask = async () => JSON.parse(JSON.stringify(await enter(request))).result;
  return {
    f,
    enter,
    request,
    ask,
    rows,
    map,
    setupState,
    parameter,
    selected,
    ui,
    database,
    reads: () => reads,
    duringQuery(fn: () => void) {
      onQuery = fn;
    },
    changeDatabase() {
      changes++;
    },
  };
}

test("shell ticket counts exact raw Files against the actual selection without a module gate", async () => {
  const s = await configuredShell();
  const ticket = JSON.parse(s.enter.begin({ token: crypto.randomUUID(), request: s.request }));
  await settle();
  const ready = JSON.parse(s.enter.take(ticket));
  assert.equal(ready.status, "ready");
  assert.deepEqual(ready.ticket, ticket);
  const observed = (matchingRowCount: number, rowCount = 21) => ({
    kind: "observed",
    evidence: { mapScript: river, rowCount, matchingRowCount },
  });
  assert.deepEqual(ready.reply.result, observed(1));
  assert.equal(s.reads(), 1);
  assert.deepEqual(JSON.parse(s.enter.take(ticket)), { status: "missing" });
  s.rows[1] = { Domain: "AnotherDomain", File: river, WorldBuilderOnly: true };
  assert.deepEqual(await s.ask(), observed(2));
  s.rows[0].File = river.toUpperCase();
  s.rows[1].File = river + " ";
  assert.deepEqual(await s.ask(), observed(0));
  s.rows.length = 0;
  assert.deepEqual(await s.ask(), observed(0, 0));
  assert.equal(s.reads(), 4);
  assert.deepEqual(s.f.calls, []);
});

const draft = "{civ7-controller}/maps/studio-run.js";

const moduleIds = ["swooper-maps", "civ7-controller", "other-map"];
async function moduleShell() {
  const s = await configuredShell();
  const [maps, controller] = moduleIds;
  const configured = [maps, controller];
  const installed = configured.map((id) => ({ id, enabled: true }));
  const active: string[] = [];
  const game = {
    gameMode: -17,
    isAnyMultiplayer: false,
    isSavedGame: false,
    get enabledModCount() {
      return configured.length;
    },
    getEnabledModId(index: number) {
      return configured[index];
    },
  };
  const modding = {
    getInstalledMods: () => installed,
    getActiveMods: () => active.map((_, i) => i),
    getModInfo: (index: number) => ({ id: active[index] }),
  };
  Object.assign(s.f.sandbox.Configuration, { getGame: () => game });
  Object.assign(s.f.sandbox, { Modding: modding, GameModeTypes: { SINGLEPLAYER: -17 } });
  const request = { ...s.request, operation: "shell.moduleStatus", input: { moduleIds } };
  const read = async () => {
    const ticket = JSON.parse(s.enter.begin({ token: crypto.randomUUID(), request }));
    await settle();
    const ready = JSON.parse(s.enter.take(ticket));
    assert.deepEqual(ready.ticket, ticket);
    assert.equal(ready.status, "ready");
    return ready.reply.result;
  };
  return { ...s, request, read, configured, installed, active, modding, game };
}

test("shell module counts separate the current configuration, installed flags and active handles", async () => {
  const s = await moduleShell();
  const [maps, controller, temporary] = moduleIds;
  const row = (
    moduleId: string,
    configuredCount: number,
    installedCount: number,
    enabledCount: number,
    activeCount: number
  ) => ({ moduleId, configuredCount, installedCount, enabledCount, activeCount });
  const catalog = [row(maps, 1, 1, 1, 0), row(controller, 1, 1, 1, 0), row(temporary, 0, 0, 0, 0)];
  assert.deepEqual(await s.read(), { kind: "observed", evidence: catalog });
  s.active.push(maps, controller);
  assert.deepEqual(await s.read(), {
    kind: "observed",
    evidence: [row(maps, 1, 1, 1, 1), row(controller, 1, 1, 1, 1), row(temporary, 0, 0, 0, 0)],
  });
  s.installed.push(
    { id: temporary, enabled: true },
    { id: temporary.toUpperCase(), enabled: true }
  );
  s.installed[0].enabled = false;
  s.configured.push(controller);
  s.active.push(controller);
  assert.deepEqual(await s.read(), {
    kind: "observed",
    evidence: [row(maps, 1, 1, 0, 1), row(controller, 2, 1, 1, 2), row(temporary, 0, 1, 1, 0)],
  });
  s.installed.push({ id: temporary, enabled: false });
  s.installed.shift();
  s.configured.push(temporary);
  assert.deepEqual(await s.read(), {
    kind: "observed",
    evidence: [row(maps, 1, 0, 0, 1), row(controller, 2, 1, 1, 2), row(temporary, 1, 2, 1, 0)],
  });
  assert.equal(s.reads(), 0);
  assert.deepEqual(s.f.calls, []);
});

test("module evidence needs one stable, new single-player shell with supported values", async () => {
  const s = await moduleShell();
  const refused = { kind: "refused", reason: "unavailable" };
  const stale = { ...s.request, expectedBoot: "prior" };
  assert.deepEqual(JSON.parse(JSON.stringify(await s.enter(stale))).result, { kind: "replaced" });
  await assert.rejects((await setup().load("game"))(s.request));
  for (const [object, key, value] of [
    [s.game, "gameMode", 17],
    [s.game, "isSavedGame", true],
    [s.game, "isAnyMultiplayer", true],
    [s.game, "isAnyMultiplayer", 0],
    [s.f.sandbox, "GameModeTypes", undefined],
    [s.ui, "isInLoading", () => true],
    [s.modding, "getInstalledMods", undefined],
    [s.installed[0], "enabled", 1],
    [s.configured, 0, ""],
    [s.modding, "getModInfo", undefined],
    [s.modding, "getActiveMods", () => [31]],
  ] as const) {
    const original = Reflect.get(object, key);
    Reflect.set(object, key, value);
    assert.deepEqual(await s.read(), refused);
    Reflect.set(object, key, original);
  }
  s.modding.getActiveMods = () => {
    s.configured[0] = moduleIds[2];
    return [];
  };
  assert.deepEqual(await s.read(), refused);
  s.modding.getActiveMods = () => {
    s.setupState.currentRevision++;
    return [];
  };
  assert.deepEqual(await s.read(), refused);
  s.modding.getActiveMods = () => [];
  assert.equal((await s.read()).kind, "observed");
  s.modding.getActiveMods = () => {
    s.f.sandbox.document = {};
    return [];
  };
  assert.deepEqual(JSON.parse(JSON.stringify(await s.enter(s.request))).result, refused);
});

async function eligibilityShell() {
  const s = await configuredShell();
  const request = {
    ...s.request,
    operation: "shell.mapEligibility",
    input: { desiredScript: draft },
  };
  async function inspect() {
    const ticket = JSON.parse(s.enter.begin({ token: crypto.randomUUID(), request }));
    await settle();
    const ready = JSON.parse(s.enter.take(ticket));
    assert.equal(ready.status, "ready");
    assert.deepEqual(ready.ticket, ticket);
    assert.equal(ready.reply.operation, request.operation);
    return ready.reply.result;
  }
  return { ...s, inspect, eligibility: request, choices: s.parameter.domain.possibleValues };
}

test("the shell separates a desired ordinary map from the current selection and hidden duplicates", async () => {
  const s = await eligibilityShell();
  const evidence = {
    selectedScript: river,
    desiredScript: draft,
    rowCount: 21,
    matchingRowCount: 0,
    standardRowCount: 0,
    matchingChoiceCount: 0,
    eligibleChoiceCount: 0,
  };
  const check = async () => assert.deepEqual(await s.inspect(), { kind: "observed", evidence });
  await check();
  s.rows[1].File = draft;
  evidence.matchingRowCount = evidence.standardRowCount = 1;
  // A registered file can be excluded by the current setup.
  await check();
  s.choices.push({ value: draft, invalidReason: 0 });
  evidence.matchingChoiceCount = evidence.eligibleChoiceCount = 1;
  await check();
  assert.equal(s.selected.value, river);
  s.selected.value = s.map.script = evidence.selectedScript = draft;
  await check();
  // Hold the selected strings and effective menu fixed while changing the sole matching row.
  s.rows[1].WorldBuilderOnly = true;
  evidence.standardRowCount = evidence.eligibleChoiceCount = 0;
  await check();
  s.rows[1].WorldBuilderOnly = false;
  s.rows[1].Domain = "OtherMaps";
  await check();
  s.rows[2].File = draft;
  evidence.matchingRowCount = 2;
  evidence.standardRowCount = evidence.eligibleChoiceCount = 1;
  await check();
  s.rows[1].File = draft.toUpperCase();
  evidence.matchingRowCount = 1;
  s.choices[1].invalidReason = 7;
  evidence.eligibleChoiceCount = 0;
  await check();
  s.choices[1].invalidReason = 0;
  s.choices.push({ value: draft, invalidReason: 0 });
  evidence.matchingChoiceCount = evidence.eligibleChoiceCount = 2;
  await check();
  assert.deepEqual(s.f.calls, []);
});

test("unsupported shell fields and torn eligibility reads cannot become a zero count", async () => {
  const s = await eligibilityShell();
  const unavailable = { kind: "refused", reason: "unavailable" };
  s.rows[1].File = draft;
  s.choices.push({ value: draft, invalidReason: 0 });
  const stale = { ...s.eligibility, expectedBoot: "old" };
  assert.deepEqual(JSON.parse(JSON.stringify(await s.enter(stale))).result, { kind: "replaced" });
  await assert.rejects((await setup().load("game"))(s.eligibility));
  s.ui.isInLoading = () => true;
  assert.deepEqual(await s.inspect(), unavailable);
  assert.equal(s.reads(), 0);
  s.ui.isInLoading = () => false;
  for (const [object, key, invalid] of [
    [s.rows[1], "WorldBuilderOnly", 0],
    [s.rows[1], "Domain", undefined],
    [s.parameter.domain, "possibleValues", undefined],
    [s.choices[1], "invalidReason", undefined],
    [s.choices[1], "invalidReason", "0"],
    [s.f.sandbox, "GameSetupDomainValueInvalidReason", undefined],
    [s.f.sandbox, "GameSetupDomainValueInvalidReason", { Valid: 1 }],
  ] as const) {
    const previous = Reflect.get(object, key);
    Reflect.set(object, key, invalid);
    assert.deepEqual(await s.inspect(), unavailable);
    Reflect.set(object, key, previous);
  }
  for (const change of [
    () => s.setupState.currentRevision++,
    () => s.changeDatabase(),
    () => {
      s.choices[1].value = "other";
    },
    () => {
      s.choices[1].invalidReason = 1;
    },
    () => {
      s.map.script = s.selected.value = draft;
    },
  ]) {
    s.choices[1] = { value: draft, invalidReason: 0 };
    s.duringQuery(change);
    assert.deepEqual(await s.inspect(), unavailable);
  }
  s.duringQuery(() => {});
  assert.equal((await s.inspect()).evidence.eligibleChoiceCount, 1);
  s.duringQuery(() => {
    s.f.sandbox.document = {};
  });
  assert.deepEqual(JSON.parse(JSON.stringify(await s.enter(s.eligibility))).result, unavailable);
});

test("the selected file remains observable without eligibility capabilities", async () => {
  const s = await eligibilityShell();
  s.rows[1].File = draft;
  s.choices.push({ value: draft, invalidReason: 0 });
  assert.equal((await s.inspect()).evidence.eligibleChoiceCount, 1);
  s.f.sandbox.GameSetupDomainValueInvalidReason = {
    get Valid() {
      throw new Error("unavailable in this document");
    },
  };
  assert.deepEqual(await s.inspect(), { kind: "refused", reason: "unavailable" });
  assert.equal((await s.ask()).evidence.mapScript, river);
});

test("shell selection needs an unchanged document, configuration and valid parameter", async () => {
  const unavailable = { kind: "refused", reason: "unavailable" };
  const s = await configuredShell();
  const old = { ...s.request, expectedBoot: "old" };
  assert.deepEqual(JSON.parse(JSON.stringify(await s.enter(old))).result, { kind: "replaced" });
  await assert.rejects(s.enter({ ...s.request, input: { file: river } }));
  s.parameter.invalidReason = 1;
  assert.deepEqual(await s.ask(), unavailable);
  s.parameter.invalidReason = 0;
  s.selected.invalidReason = 1;
  assert.deepEqual(await s.ask(), unavailable);
  s.selected.invalidReason = 0;
  s.selected.value = river.toUpperCase();
  assert.deepEqual(await s.ask(), unavailable);
  s.selected.value = river;
  s.ui.isInLoading = () => true;
  assert.deepEqual(await s.ask(), unavailable);
  assert.equal(s.reads(), 0);
  s.ui.isInLoading = () => false;
  for (const change of [
    () => s.setupState.currentRevision++,
    () => s.changeDatabase(),
    () => {
      s.selected.invalidReason = 1;
    },
  ]) {
    s.duringQuery(change);
    assert.deepEqual(await s.ask(), unavailable);
  }
  s.selected.invalidReason = 0;
  s.duringQuery(() => {
    s.map.script = s.selected.value = "another";
  });
  assert.deepEqual(await s.ask(), unavailable);
  s.duringQuery(() => {
    s.f.sandbox.document = {};
  });
  assert.deepEqual(await s.ask(), unavailable);
  assert.equal(s.reads(), 5);
});

test("unreadable shell queries cannot supply an empty or partial count", async () => {
  const s = await configuredShell();
  for (const rows of [undefined, null, {}, "", [...s.rows, {}], [{ File: " " }], [{ File: 0 }]]) {
    s.database.query = () => rows;
    assert.deepEqual(await s.ask(), { kind: "refused", reason: "unavailable" });
  }
  s.database.query = () => {
    throw new Error("private");
  };
  assert.deepEqual(await s.ask(), { kind: "refused", reason: "unavailable" });
  s.database.query = function* () {
    const cursor = { File: river };
    yield cursor;
    cursor.File = "other";
    yield cursor;
  };
  assert.deepEqual((await s.ask()).evidence, {
    mapScript: river,
    rowCount: 2,
    matchingRowCount: 1,
  });
  s.database.query = () => s.rows.values();
  assert.equal((await s.ask()).evidence.matchingRowCount, 1);
  s.database.query = () => ({ 0: s.rows[0], length: 1 });
  assert.equal((await s.ask()).evidence.rowCount, 1);
});

const studio = {
  mapScript: draft,
  mapSize: "MAPSIZE_STANDARD",
  mapSeed: -456,
  gameSeed: 789,
  playerCount: 6,
  gameOptions: {},
  mapOptions: {},
  playerOptions: [],
};
const installedSetup = {
  modId: "swooper-maps",
  mapScript: "{swooper-maps}/maps/terrain.js",
  mapSize: "MAPSIZE_LARGE",
  mapSeed: -1486618096,
  gameSeed: 2147483647,
};
async function startShell(ready = true, named = false, overrides: Record<string, unknown> = {}) {
  const s = await moduleShell();
  const script = named ? installedSetup.mapScript : draft;
  if (!named) {
    s.configured.shift();
    s.installed.shift();
  }
  s.rows.push({ Domain: "StandardMaps", File: script, WorldBuilderOnly: false });
  s.parameter.domain.possibleValues.push({ value: script, invalidReason: 0 });
  const sandbox = s.f.sandbox;
  const calls: unknown[] = [];
  const ids = [0, 1, 2, 3, 4, 5];
  const player = { slotStatus: ready ? 3 : 1 };
  const game = Object.assign(s.game, {
    gameSeed: ready ? 789 : 11,
    participatingPlayerIDs: ids,
    hiddenPlayerCount: 0,
    aiPlayerIDs: ready ? ids.slice(1) : [...ids],
    humanPlayerIDs: ready ? [0] : ([] as number[]),
  });
  const hash = (value: string) =>
    value === "MAPSIZE_STANDARD" ? 172 : value === "MAPSIZE_LARGE" ? 190 : -54;
  const size = ready ? studio.mapSize : "MAPSIZE_SMALL";
  const map = Object.assign(s.map, {
    mapSize: hash(size),
    mapSeed: ready ? -456 : 10,
    maxMajorPlayers: 6,
  });
  if (ready) map.script = s.selected.value = draft;
  function param(value: string | number) {
    return { readOnly: false, invalidReason: 0, value: { invalidReason: 0, value } };
  }
  const sizes: { value: string; invalidReason?: number }[] = [
    { value: "MAPSIZE_SMALL", invalidReason: 0 },
    { value: "MAPSIZE_STANDARD", invalidReason: 0 },
  ];
  const defaults = [{ Domain: "StandardMapSizes", DefaultPlayers: 10 }];
  {
    sizes.push({ value: installedSetup.mapSize, invalidReason: 0 });
    const read = s.database.query.bind(s.database);
    Object.assign(s.database, {
      query(name: string, sql: string, key?: string) {
        if (key === undefined) return read(name, sql);
        assert.equal(name, "config");
        if (!named) {
          assert.equal(
            sql,
            "SELECT MinPlayers, MaxPlayers, DefaultPlayers from MapSizes where MapSizeType=?"
          );
          const max = key === "MAPSIZE_LARGE" ? 10 : 8;
          return [{ MinPlayers: 2, MaxPlayers: max, DefaultPlayers: max }];
        }
        assert.equal(sql, "SELECT DefaultPlayers from MapSizes where MapSizeType=?");
        assert.equal(key, installedSetup.mapSize);
        return defaults.map(({ DefaultPlayers }) => ({ DefaultPlayers }));
      },
    });
  }
  const params: Record<string, ReturnType<typeof param>> = {
    Map: Object.assign(s.parameter, { readOnly: false }),
    MapSize: Object.assign(param(size), { domain: { possibleValues: sizes } }),
    MapRandomSeed: param(map.mapSeed),
    GameRandomSeed: param(game.gameSeed),
  };
  const setup = Object.assign(s.setupState, {
    findGameParameter: (key: string) => params[key],
    setGameParameterValue(key: string, value: string | number) {
      calls.push([key, value]);
      params[key].value.value = value;
    },
  });
  const editMap = {
    setScript(value: string) {
      calls.push(["script", value]);
      map.script = value;
    },
    setMapSize(value: string) {
      calls.push(["size", value]);
      map.mapSize = hash(value);
      if (named) return;
      const max = value === "MAPSIZE_LARGE" ? 10 : 8;
      map.maxMajorPlayers = max;
      for (let i = ids.length; i < max; i++) {
        ids.push(i);
        game.aiPlayerIDs.push(i);
      }
    },
    setMapSeed(value: number) {
      calls.push(["mapSeed", value]);
      map.mapSeed = value;
    },
    setMaxMajorPlayers(value: number) {
      calls.push(["max", value]);
      map.maxMajorPlayers = value;
    },
  };
  Object.assign(s.database, { makeHash: hash });
  Object.assign(sandbox.Configuration, {
    getPlayer: (id: number) =>
      id === 0 ? player : ids.includes(id) ? { slotStatus: 1 } : undefined,
    editMap: () => editMap,
    editGame: () => ({
      setGameSeed(value: number) {
        calls.push(["gameSeed", value]);
        game.gameSeed = value;
      },
      setParticipatingPlayerCount(value: number) {
        calls.push(["count", value]);
        while (ids.length < value) {
          game.aiPlayerIDs.push(ids.length);
          ids.push(ids.length);
        }
        ids.length = value;
        game.aiPlayerIDs.length = value - game.humanPlayerIDs.length;
      },
    }),
    editPlayer: (id: number) => ({
      setSlotStatus(status: number) {
        calls.push(["human", id, status]);
        player.slotStatus = status;
        game.aiPlayerIDs = ids.slice(1);
        game.humanPlayerIDs = [id];
      },
    }),
  });
  let result: unknown = true;
  Object.assign(sandbox, {
    SlotStatus: { SS_COMPUTER: 1, SS_TAKEN: 3 },
    ServerType: { SERVER_TYPE_NONE: -7 },
    Network: {
      hostGame(server: number) {
        calls.push(["host", server]);
        if (result instanceof Error) throw result;
        return result;
      },
    },
  });
  function begin(operation: string, expected?: unknown, requestId = "studio") {
    const wanted = named ? installedSetup : { ...studio, ...overrides };
    const input = expected ? { setup: wanted, expected } : { setup: wanted };
    return JSON.parse(
      s.enter.begin({
        token: crypto.randomUUID(),
        request: { ...s.request, requestId, operation, input },
      })
    );
  }
  async function run(operation: string, expected?: unknown, requestId?: string) {
    const ticket = begin(operation, expected, requestId);
    await settle();
    const ready = JSON.parse(s.enter.take(ticket));
    assert.equal(ready.status, "ready");
    assert.deepEqual(ready.ticket, ticket);
    return ready.reply.result;
  }
  return {
    ...s,
    setup,
    params,
    map,
    game,
    ids,
    player,
    editMap,
    defaults,
    sizes,
    calls,
    begin,
    run,
    inspect: () => run("shell.setupInspect"),
    apply: (e: unknown) => run("shell.setupApply", e),
    host: (e: unknown) => run("shell.hostStart", e),
    reply: (value: unknown) => {
      result = value;
    },
  };
}

const savedRiver = {
  id: "river-trial",
  displayName: "River Trial",
  fileName: "River Trial.Civ7Cfg",
};
async function configuredDraft() {
  const s = await startShell(false, false, {
    savedConfig: savedRiver,
    mapSize: "MAPSIZE_LARGE",
    playerCount: 10,
    gameOptions: {
      Age: "AGE_ANTIQUITY",
      Difficulty: "DIFFICULTY_DEITY",
      GameSpeeds: "GAMESPEED_STANDARD",
    },
    mapOptions: { StartPosition: "START_POSITION_STANDARD" },
    playerOptions: [
      {
        playerId: 9,
        options: { PlayerCivilization: "CIVILIZATION_ROME", PlayerLeader: "LEADER_AUGUSTUS" },
      },
    ],
  });
  const events = new Map<string, (...args: unknown[]) => void>();
  const file = {
    fileName: savedRiver.fileName,
    displayName: savedRiver.displayName,
    location: 1,
    locationCategories: 0,
    isDirectory: false,
    isAutosave: false,
    isQuicksave: false,
    isPrevious: false,
    type: 3,
    contentType: 4,
    enabledMods: [],
    slot: 7,
    additionalInfo: "x",
  };
  const files = [file];
  const native = { result: 1, accepted: true, advance: true };
  const sandbox = s.f.sandbox;
  const closed: number[] = [];
  Object.assign(sandbox, {
    setTimeout,
    clearTimeout,
    SaveLocations: { LOCAL_STORAGE: 1 },
    SaveLocationCategories: { NORMAL: 1, QUICKSAVE: 2, AUTOSAVE: 4 },
    SaveTypes: { SINGLE_PLAYER: 3 },
    SaveFileTypes: { GAME_CONFIGURATION: 4 },
    SerializerResult: { RESULT_OK: 1, RESULT_PENDING: 2 },
    engine: {
      on: (event: string, fn: (...args: unknown[]) => void) => events.set(event, fn),
      off: (event: string) => events.delete(event),
    },
    GameStateStorage: {
      querySaveGameList(params: unknown) {
        assert.deepEqual(JSON.parse(JSON.stringify(params)), {
          Location: 1,
          Type: 3,
          ContentType: 4,
          LocationOptions: 1,
          ForceRefresh: true,
        });
        queueMicrotask(() => {
          const fn = events.get("FileListQueryResults");
          fn?.(41, []);
          fn?.(42, files);
        });
        return 42;
      },
      closeFileListQuery(id: number) {
        closed.push(id);
      },
    },
  });
  Object.assign(sandbox.Network, {
    loadGame(entry: unknown, server: number) {
      s.calls.push(["load", server, JSON.parse(JSON.stringify(entry))]);
      if (native.advance) s.setup.currentRevision++;
      events.get("LoadComplete")?.({ result: 2 });
      events.get("LoadComplete")?.({ result: native.result });
      return native.accepted;
    },
  });
  function choice(value: string, desired: string) {
    return {
      invalidReason: 0,
      readOnly: false,
      value: { value, invalidReason: 0 },
      domain: { possibleValues: [value, desired].map((value) => ({ value, invalidReason: 0 })) },
    };
  }
  const leader = choice("RANDOM", "LEADER_AUGUSTUS");
  const civ = choice("RANDOM", "CIVILIZATION_ROME");
  const position = choice("DEFAULT", "START_POSITION_STANDARD");
  Object.assign(s.params, {
    Age: choice("AGE_MODERN", "AGE_ANTIQUITY"),
    Difficulty: choice("DIFFICULTY_PRINCE", "DIFFICULTY_DEITY"),
    GameSpeeds: choice("GAMESPEED_FAST", "GAMESPEED_STANDARD"),
    StartPosition: position,
  });
  const player = (id: number, key: string) => {
    assert.equal(s.game.participatingPlayerIDs.length, 10);
    assert.equal(s.player.slotStatus, 3);
    assert.equal(id, 9);
    return key === "PlayerLeader" ? leader : civ;
  };
  Object.assign(s.setup, {
    findPlayerParameter: player,
    setPlayerParameterValue(id: number, key: string, value: string) {
      s.calls.push([id, key, value]);
      player(id, key).value.value = value;
    },
  });
  return { ...s, native, closed, files, events, leader, civ, position };
}
test("draft load, rules, size, actual roster and explicit choices are independently verified before Host", async () => {
  const s = await configuredDraft();
  for (const step of ["saved", "rules", "settings", "human", "options"]) {
    const before = await s.inspect();
    assert.equal(before.evidence?.step, step, JSON.stringify(before));
    assert.equal((await s.apply(before.evidence)).kind, "applied");
    assert.equal(s.events.size, 0);
  }
  assert.deepEqual(s.closed, [42]);
  assert.deepEqual(s.calls[0], [
    "load",
    -7,
    {
      Location: 1,
      LocationCategories: 0,
      Type: 3,
      ContentType: 4,
      FileName: savedRiver.fileName,
      DisplayName: savedRiver.displayName,
      Slot: 7,
      AdditionalInfo: "x",
    },
  ]);
  assert.deepEqual(s.calls.slice(-2), [
    [9, "PlayerLeader", "LEADER_AUGUSTUS"],
    [9, "PlayerCivilization", "CIVILIZATION_ROME"],
  ]);
  const ready = (await s.inspect()).evidence;
  assert.equal(ready.step, "ready");
  assert.equal(ready.playerCount, 10);
  assert.equal(ready.choices.length, 6);
  s.civ.value.value = "RANDOM";
  assert.equal((await s.host(ready)).kind, "refused");
  s.civ.value.value = "CIVILIZATION_ROME";
  assert.deepEqual(await s.host(ready), { kind: "returned", accepted: true });
  assert.equal((await s.host(ready)).kind, "refused");
  assert.equal(s.calls.filter((x) => Array.isArray(x) && x[0] === "host").length, 1);
});

test("saved inspection matches the scoped filename and loads with Civ's own display label", async () => {
  const s = await configuredDraft();
  s.files[0].locationCategories = 1;
  s.files[0].displayName = "Native title";
  s.files.push({
    ...s.files[0],
    fileName: "Elsewhere.Civ7Cfg",
    displayName: savedRiver.displayName,
  });
  const before = await s.inspect();
  assert.equal(before.evidence.step, "saved");
  assert.deepEqual(s.calls, []);
  assert.equal((await s.apply(before.evidence)).kind, "applied");
  assert.deepEqual(s.calls, [
    [
      "load",
      -7,
      {
        Location: 1,
        LocationCategories: 1,
        Type: 3,
        ContentType: 4,
        FileName: savedRiver.fileName,
        DisplayName: "Native title",
        Slot: 7,
        AdditionalInfo: "x",
      },
    ],
  ]);
});

async function savedWithMods() {
  const s = await configuredDraft();
  Object.assign(s.files[0], { enabledMods: [{ ID: "private-addon" }] });
  const addon = { id: "private-addon", enabled: false, handle: 0, allowance: 7 };
  Object.assign(s.installed[0], { handle: 1, allowance: 7 });
  s.installed.push(addon);
  Object.assign(s.f.sandbox, { ModAllowance: { Full: 7 } });
  Object.assign(s.modding, {
    getModulesToExclude() {
      assert.equal(this, s.modding);
      return ["excluded"];
    },
    getModHandle(id: string) {
      assert.equal(this, s.modding);
      return id === addon.id || id === "alias" ? 0 : null;
    },
  });
  return { ...s, addon };
}

test("saved setup refuses missing and unowned add-ons before load or setup writes", async () => {
  for (const variant of ["missing", "uninstalled", "unowned"]) {
    const s = await savedWithMods();
    if (variant === "missing") Object.assign(s.files[0], { enabledMods: [{ ID: "obsolete" }] });
    if (variant === "uninstalled") s.installed.pop();
    if (variant === "unowned") s.addon.allowance = 0;
    assert.deepEqual(await s.inspect(), {
      kind: "refused",
      reason: "unavailable",
      check: "saved-mod-incompatible",
    });
    assert.deepEqual(s.calls, []);
    assert.deepEqual(s.closed, [42]);
    assert.equal(s.events.size, 0);
  }
});

test("saved setup with unverifiable metadata or bindings stays read-only", async () => {
  type Shell = Awaited<ReturnType<typeof savedWithMods>>;
  const changes: ((s: Shell) => void)[] = [
    ...[undefined, null, {}, [null], [{ modID: "other" }], [{ ID: "" }]].map(
      (enabledMods) => (s: Shell) => Object.assign(s.files[0], { enabledMods, requiredMods: [] })
    ),
    (s) => Object.assign(s.f.sandbox, { ModAllowance: undefined }),
    (s) => Object.assign(s.modding, { getModHandle: undefined }),
    (s) => Object.assign(s.modding, { getModulesToExclude: () => null }),
    (s) =>
      Object.assign(s.modding, {
        getInstalledMods: () => {
          throw new Error("private");
        },
      }),
    (s) => Object.assign(s.addon, { allowance: undefined }),
  ];
  for (const change of changes) {
    const s = await savedWithMods();
    change(s);
    assert.deepEqual(await s.inspect(), {
      kind: "refused",
      reason: "unavailable",
      check: "saved-unverified",
    });
    assert.deepEqual(s.calls, []);
    assert.deepEqual(s.closed, [42]);
    assert.equal(s.events.size, 0);
  }
});

test("eligible saved add-ons allow one load and still require Controller after load", async () => {
  const s = await savedWithMods();
  Object.assign(s.files[0], {
    enabledMods: [{ ID: "excluded" }, { ID: s.addon.id }, { ID: "alias" }],
    requiredMods: [{ ID: "unrelated" }],
  });
  const before = await s.inspect();
  assert.equal(before.evidence?.step, "saved", JSON.stringify(before));
  assert.deepEqual(s.calls, []);
  assert.equal((await s.apply(before.evidence)).kind, "applied");
  s.configured.length = 0;
  assert.equal((await s.inspect()).check, "module-civ7-controller");
  assert.equal(s.calls.length, 1);
  assert.doesNotMatch(JSON.stringify(s.calls), /enabledMods|requiredMods|private-addon/);
  assert.equal(s.addon.enabled, false);
});

test("saved inspection distinguishes query and identity failures without leaking file metadata", async () => {
  for (const [check, change] of [
    ["saved-empty", null],
    ["saved-location", { location: 0 }],
    ["saved-category", { locationCategories: 2 }],
    ["saved-category", { locationCategories: 4 }],
    ["saved-category", { locationCategories: 3 }],
    ["saved-category", { locationCategories: null }],
    ["saved-category", { locationCategories: undefined }],
    ["saved-category", { locationCategories: "0" }],
    ["saved-type", { type: 0 }],
    ["saved-content", { contentType: 0 }],
    ["saved-filename", { fileName: "Elsewhere.Civ7Cfg" }],
    ["saved-stem-only", { fileName: savedRiver.displayName }],
    ["saved-entry", { isDirectory: true }],
    ["saved-entry", { isQuicksave: true }],
    ["saved-entry", { isAutosave: true }],
    ["saved-entry", { isPrevious: true }],
    ["saved-entry", { isAutosave: undefined }],
    ["saved-entry", { locationCategories: 1, isQuicksave: true }],
    ["saved-entry", { displayName: undefined }],
  ] as const) {
    const s = await configuredDraft();
    if (change) Object.assign(s.files[0], change);
    else s.files.pop();
    assert.deepEqual(await s.inspect(), { kind: "refused", reason: "unavailable", check });
    assert.deepEqual(s.calls, []);
    assert.deepEqual(s.closed, [42]);
    assert.equal(s.events.size, 0);
  }
});

test("saved category is checked only after identifying one local single-player config", async () => {
  for (const [change, check] of [
    [{ fileName: savedRiver.displayName }, "saved-stem-only"],
    [{ type: 7 }, "saved-type"],
    [{ contentType: 7 }, "saved-content"],
    [{}, "saved-category"],
  ] as const) {
    const s = await configuredDraft();
    Object.assign(s.files[0], { locationCategories: 7, ...change });
    assert.equal((await s.inspect()).check, check);
    assert.deepEqual(s.calls, []);
    assert.deepEqual(s.closed, [42]);
  }
  for (const other of [
    { locationCategories: 1 },
    { locationCategories: 4 },
    { fileName: savedRiver.displayName },
  ]) {
    const s = await configuredDraft();
    s.files.push({ ...s.files[0], ...other });
    assert.equal((await s.inspect()).check, "saved-ambiguous");
    assert.deepEqual(s.calls, []);
  }
});

test("a local config needs its own enumerable category, never an inferred zero", async () => {
  for (const variant of ["missing", "inherited", "hidden"]) {
    const s = await configuredDraft();
    const file = s.files[0];
    Reflect.deleteProperty(file, "locationCategories");
    if (variant === "inherited") Object.setPrototypeOf(file, { locationCategories: 0 });
    if (variant === "hidden") Object.defineProperty(file, "locationCategories", { value: 0 });
    assert.equal((await s.inspect()).check, "saved-category");
    assert.deepEqual(s.calls, []);
  }
});

test("saved lookup refuses missing bindings and never follows a late list into load", async () => {
  for (const [key, check] of [
    ["GameStateStorage", "saved-storage"],
    ["engine", "saved-events"],
    ["SaveTypes", "saved-constants"],
    ["SerializerResult", "saved-load"],
  ]) {
    const s = await configuredDraft();
    Reflect.deleteProperty(s.f.sandbox, key);
    assert.equal((await s.inspect()).check, check);
    assert.deepEqual(s.calls, []);
    assert.deepEqual(s.closed, []);
  }
  for (const id of [-1, 0]) {
    const s = await configuredDraft();
    let late: ((...args: unknown[]) => void) | undefined;
    s.f.sandbox.setTimeout = (expire: () => void, ms: number) => {
      if (ms === 800) queueMicrotask(expire);
      return 1;
    };
    s.f.sandbox.clearTimeout = () => {};
    Object.assign(s.f.sandbox.GameStateStorage, {
      querySaveGameList() {
        late = s.events.get("FileListQueryResults");
        late?.(41, s.files);
        return id;
      },
    });
    assert.equal((await s.inspect()).check, id === -1 ? "saved-query-id" : "saved-timeout");
    late?.(id, s.files);
    assert.deepEqual(s.calls, []);
    assert.equal(s.events.size, 0);
    assert.deepEqual(s.closed, id === -1 ? [] : [0]);
  }
});

test("ambiguous files, refused loads, unsuccessful events and stale revisions cannot authorize overrides", async () => {
  for (const variant of ["duplicate", "false", "failure", "stale"]) {
    const s = await configuredDraft();
    if (variant === "duplicate") s.files.push(s.files[0]);
    const before = await s.inspect();
    if (variant === "duplicate") {
      assert.equal(before.check, "saved-ambiguous");
      assert.deepEqual(s.calls, []);
      continue;
    }
    if (variant === "false") s.native.accepted = false;
    if (variant === "failure") s.native.result = 0;
    if (variant === "stale") s.native.advance = false;
    const outcome = await s.apply(before.evidence);
    if (variant === "stale") assert.equal((await s.inspect()).check, "saved-unverified");
    else assert.equal(outcome.kind, "partial");
    assert.equal((await s.apply(before.evidence)).kind, "refused");
    assert.equal(s.calls.length, 1);
    assert.equal(s.events.size, 0);
  }
});

test("draft rejects out-of-domain choices and out-of-range slots with the exact field", async () => {
  const s = await startShell(true, false, { mapOptions: { StartPosition: "LOCKED" } });
  Object.assign(s.params, {
    StartPosition: {
      invalidReason: 0,
      readOnly: false,
      value: { value: "DEFAULT", invalidReason: 0 },
      domain: { possibleValues: [{ value: "LOCKED", invalidReason: 1 }] },
    },
  });
  assert.deepEqual(await s.inspect(), {
    kind: "refused",
    reason: "unavailable",
    check: "option-choice",
    parameter: "StartPosition",
  });
  assert.deepEqual(s.calls, []);
  const bad = await startShell(true, false, {
    playerOptions: [{ playerId: 6, options: { PlayerLeader: "RANDOM" } }],
  });
  assert.equal((await bad.inspect()).check, "player-slot");
  const tooMany = await startShell(true, false, { playerCount: 9 });
  assert.equal((await tooMany.inspect()).check, "size-range");
});

test("a draft rechecks modules, actual slots and native exclusion lists without inverting them", async () => {
  const s = await startShell(true, false, {
    gameOptions: { Victories: ["VICTORY_A", "VICTORY_B"] },
  });
  const value = (value: string) => ({ value, invalidReason: 0 });
  const option = {
    readOnly: false,
    invalidReason: 0,
    values: [value("VICTORY_A")],
    domain: { possibleValues: ["VICTORY_A", "VICTORY_B"].map(value) },
  };
  Object.assign(s.params, { Victories: option });
  Object.assign(s.setup, {
    setGameParameterValue(key: string, values: string[]) {
      assert.equal(key, "Victories");
      s.calls.push([...values]);
      option.values = [...values].reverse().map(value);
    },
  });
  s.map.maxMajorPlayers = 8;
  const before = (await s.inspect()).evidence;
  assert.equal(before.playerCount, 6);
  assert.equal(before.step, "options");
  s.installed[0].enabled = false;
  assert.equal((await s.inspect()).check, "module-civ7-controller");
  assert.equal((await s.apply(before)).kind, "refused");
  s.installed[0].enabled = true;
  option.readOnly = true;
  assert.equal((await s.inspect()).check, "option-read-only");
  option.readOnly = false;
  assert.equal((await s.apply(before)).kind, "applied");
  const ready = (await s.inspect()).evidence;
  assert.equal(ready.step, "ready");
  assert.deepEqual(ready.choices, [{ parameter: "Victories", value: ["VICTORY_B", "VICTORY_A"] }]);
  option.values.pop();
  assert.equal((await s.host(ready)).kind, "refused");
  assert.deepEqual(s.calls, [["VICTORY_A", "VICTORY_B"]]);
});

test("the exact six-player shell needs no setup and a host result never implies launch", async () => {
  for (const [result, receipt] of [
    [true, { kind: "returned", accepted: true }],
    [false, { kind: "returned", accepted: false }],
    [undefined, { kind: "unknown", returned: "void" }],
    [1, { kind: "unknown" }],
    [new Error("after dispatch"), { kind: "unknown" }],
  ] as const) {
    const s = await startShell();
    const read = await s.inspect();
    assert.deepEqual(read, {
      kind: "observed",
      evidence: {
        revision: 7,
        step: "ready",
        human: true,
        mapScript: draft,
        mapSize: "MAPSIZE_STANDARD",
        playerCount: 6,
        defaultPlayers: 8,
        mapSeed: -456,
        gameSeed: 789,
      },
    });
    assert.deepEqual(s.calls, []);
    s.reply(result);
    assert.deepEqual(await s.host(read.evidence), receipt);
    assert.equal((await s.host(read.evidence)).kind, "refused");
    assert.deepEqual(s.calls, [["host", -7]]);
  }
});

test("settings, guarded read, human and host are separate calls even when readback is immediate", async () => {
  const s = await startShell(false);
  const first = await s.inspect();
  assert.equal(first.evidence.step, "settings");
  assert.deepEqual(s.calls, []);
  assert.deepEqual(await s.apply(first.evidence), { kind: "applied", revision: 7 });
  assert.deepEqual(s.calls, [
    ["script", draft],
    ["Map", draft],
    ["size", "MAPSIZE_STANDARD"],
    ["MapSize", "MAPSIZE_STANDARD"],
    ["mapSeed", -456],
    ["MapRandomSeed", -456],
    ["gameSeed", 789],
    ["GameRandomSeed", 789],
    ["max", 6],
    ["count", 6],
  ]);
  assert.equal((await s.apply(first.evidence)).kind, "refused");
  const next = (await s.inspect()).evidence;
  assert.equal(next.step, "human");
  assert.deepEqual(await s.apply(next), { kind: "applied", revision: 7 });
  assert.deepEqual(s.calls.slice(10), [["human", 0, 3]]);
  const final = (await s.inspect()).evidence;
  assert.equal(final.step, "ready");
  assert.deepEqual(await s.host(final), { kind: "returned", accepted: true });
  assert.deepEqual(s.calls.slice(11), [["host", -7]]);
});

test("expiry of an uncollected setup ticket followed by a later revision cannot change slot or host", async () => {
  const s = await startShell(false);
  let now = 100;
  const frames: (() => void)[] = [];
  Object.assign(s.f.sandbox, {
    Date: { now: () => now },
    engine: { on: (_name: string, fn: () => void) => frames.push(fn) },
  });
  const ticket = s.begin("shell.setupApply", (await s.inspect()).evidence);
  await settle();
  assert.equal(s.calls.length, 10);
  now += 6000;
  assert.deepEqual(JSON.parse(s.enter.take(ticket)), { status: "expired" });
  s.setup.currentRevision++;
  for (let i = 0; i < 2; i++) {
    for (const fn of frames) fn();
    await settle();
  }
  assert.equal(s.calls.length, 10);
  assert.equal(s.player.slotStatus, 1);
});

test("draft Apply and Host recheck the sole Controller and unique eligible Studio map", async () => {
  type Shell = Awaited<ReturnType<typeof startShell>>;
  const mutations: ((s: Shell) => void)[] = [
    (s) => s.installed.pop(),
    (s) => {
      s.installed[0].enabled = false;
    },
    (s) => s.installed.push(s.installed[0]),
    (s) => s.configured.pop(),
    (s) => s.configured.push("civ7-controller"),
    (s) => s.rows.pop(),
    (s) => s.rows.push(s.rows[s.rows.length - 1]),
    (s) => {
      s.rows[s.rows.length - 1].WorldBuilderOnly = true;
    },
    (s) => s.parameter.domain.possibleValues.pop(),
    (s) => s.parameter.domain.possibleValues.push({ value: draft, invalidReason: 0 }),
    (s) => {
      s.parameter.domain.possibleValues[1].invalidReason = 1;
    },
  ];
  for (const ready of [false, true]) {
    for (const mutate of mutations) {
      const s = await startShell(ready);
      assert.deepEqual(s.configured, ["civ7-controller"]);
      const before = (await s.inspect()).evidence;
      assert.ok(before);
      mutate(s);
      const result = ready ? await s.host(before) : await s.apply(before);
      assert.equal(result.kind, "refused", String(mutate));
      assert.deepEqual(s.calls, []);
    }
  }
});

test("same-revision changes to signed seeds, slot, order, eligibility or configuration withhold host", async () => {
  let s = await startShell();
  const expected = (await s.inspect()).evidence;
  for (const change of [
    () => s.ids.reverse(),
    () => {
      s.player.slotStatus = 1;
    },
    () => {
      s.game.aiPlayerIDs.reverse();
    },
    () => {
      s.game.humanPlayerIDs = [1];
    },
    () => {
      s.game.hiddenPlayerCount = 1;
    },
    () => {
      s.map.mapSeed = 789;
      s.game.gameSeed = -456;
      s.params.MapRandomSeed.value.value = 789;
      s.params.GameRandomSeed.value.value = -456;
    },
    () => {
      s.params.GameRandomSeed.value.invalidReason = 2;
    },
    () => {
      s.installed[0].enabled = false;
    },
    () => {
      s.parameter.domain.possibleValues[1].invalidReason = 1;
    },
    () => {
      s.game.isSavedGame = true;
    },
    () => {
      s.setup.currentRevision++;
    },
  ]) {
    s = await startShell();
    // Each negative must independently start at the identical ready snapshot.
    assert.deepEqual((await s.inspect()).evidence, expected);
    change();
    assert.equal((await s.host(expected)).kind, "refused");
    assert.deepEqual(s.calls, []);
  }
});

test("setup refuses before writes and distinguishes first-setter uncertainty from later failure", async () => {
  const s = await startShell(false);
  const expected = (await s.inspect()).evidence;
  s.params.MapSize.readOnly = true;
  assert.equal((await s.apply(expected)).kind, "refused");
  s.params.MapSize.readOnly = false;
  s.ids.reverse();
  assert.equal((await s.apply(expected)).kind, "refused");
  s.ids.reverse();
  assert.deepEqual(s.calls, []);
  s.editMap.setScript = () => {
    throw new Error("during setter");
  };
  assert.deepEqual(await s.apply(expected), { kind: "partial", setupWrites: "possible" });
  const partial = await startShell(false);
  partial.setup.setGameParameterValue = () => {
    throw new Error("after setter");
  };
  assert.deepEqual(await partial.apply(expected), { kind: "partial", setupWrites: "observed" });
  assert.deepEqual(partial.calls, [["script", draft]]);
});

test("Standard must be unique and valid before either first setter or host", async () => {
  for (const ready of [false, true]) {
    const s = await startShell(ready);
    const expected = (await s.inspect()).evidence;
    const standard = { value: studio.mapSize, invalidReason: 0 };
    for (const candidates of [
      [],
      [standard, standard],
      [{ ...standard, invalidReason: 1 }],
      [{ value: studio.mapSize }],
    ]) {
      s.sizes.splice(1, s.sizes.length, ...candidates);
      assert.equal((await s.inspect()).kind, "refused");
      assert.equal((await (ready ? s.host(expected) : s.apply(expected))).kind, "refused");
      assert.deepEqual(s.calls, []);
    }
  }
});
test("a single changed seed does not rewrite size, slots, map or the other seed", async () => {
  const s = await startShell();
  s.map.mapSeed = s.params.MapRandomSeed.value.value = 5;
  const expected = (await s.inspect()).evidence;
  assert.equal((await s.apply(expected)).kind, "applied");
  assert.deepEqual(s.calls, [
    ["mapSeed", -456],
    ["MapRandomSeed", -456],
  ]);
  const early = (await s.inspect()).evidence;
  assert.equal((await s.host(early)).kind, "returned");
});

test("installed Start resizes from native defaults and hosts exactly once after fresh human and settings reads", async () => {
  const s = await startShell(false, true);
  s.defaults.push({ Domain: "DistantLandsMapSizes", DefaultPlayers: 10 });
  const inspect = async () => (await s.run("shell.namedInspect")).evidence;
  const before = await inspect();
  assert.equal(before.step, "settings");
  assert.equal(before.playerCount, 6);
  assert.equal(before.defaultPlayers, 10);
  assert.deepEqual(await s.run("shell.namedApply", before), { kind: "applied", revision: 7 });
  assert.deepEqual(s.calls.slice(-2), [
    ["max", 10],
    ["count", 10],
  ]);
  s.setup.currentRevision++;
  assert.deepEqual(await s.run("shell.namedApply", await inspect()), {
    kind: "applied",
    revision: 8,
  });
  const ready = await inspect();
  const { mapScript, mapSize, mapSeed, gameSeed } = installedSetup;
  assert.deepEqual(ready, {
    revision: 8,
    mapScript,
    mapSize,
    mapSeed,
    gameSeed,
    playerCount: 10,
    defaultPlayers: 10,
    human: true,
    step: "ready",
  });
  const host = () => s.run("shell.namedHost", ready);
  s.defaults[0].DefaultPlayers = 8;
  assert.equal((await host()).kind, "refused");
  s.defaults[0].DefaultPlayers = 10;
  s.game.aiPlayerIDs.reverse();
  assert.equal((await host()).kind, "refused");
  s.game.aiPlayerIDs.reverse();
  s.map.mapSeed++;
  assert.equal((await host()).kind, "refused");
  s.map.mapSeed--;
  assert.deepEqual(await host(), { kind: "returned", accepted: true });
  assert.equal((await host()).kind, "refused");
  assert.deepEqual(s.calls.slice(11), [["host", -7]]);
});
test("installed Start can verify a synchronous resize at setter exit without another revision", async () => {
  for (const requestId of ["original", "new-intent"]) {
    const s = await startShell(false, true);
    s.setup.currentRevision = 4;
    const resize = s.editMap.setMaxMajorPlayers;
    s.editMap.setMaxMajorPlayers = (count) => {
      resize(count);
      s.setup.currentRevision = 5;
    };
    const inspect = async (id: string) =>
      (await s.run("shell.namedInspect", undefined, id)).evidence;
    const initial = await inspect("original");
    assert.deepEqual(await s.run("shell.namedApply", initial, "original"), {
      kind: "applied",
      revision: 5,
    });
    const human = await inspect(requestId);
    assert.equal(human.step, "human");
    assert.equal(human.revision, 5);
    const writes = s.calls.length;
    const apply = () => s.run("shell.namedApply", human, requestId);
    s.defaults[0].DefaultPlayers = 8;
    assert.equal((await apply()).kind, "refused");
    assert.equal(
      (await s.run("shell.namedApply", await inspect(requestId), requestId)).kind,
      "refused"
    );
    s.defaults[0].DefaultPlayers = 10;
    s.game.aiPlayerIDs.reverse();
    assert.equal((await apply()).kind, "refused");
    s.game.aiPlayerIDs.reverse();
    s.map.mapSeed++;
    assert.equal((await apply()).kind, "refused");
    s.map.mapSeed--;
    assert.equal(s.calls.length, writes);
    assert.deepEqual(await apply(), { kind: "applied", revision: 5 });
    const ready = await inspect(requestId);
    assert.equal(ready.step, "ready");
    const host = () => s.run("shell.namedHost", ready, requestId);
    assert.deepEqual(await host(), { kind: "returned", accepted: true });
    assert.equal((await host()).kind, "refused");
    assert.deepEqual(s.calls.slice(writes), [
      ["human", 0, 3],
      ["host", -7],
    ]);
  }
});

test("installed Start refuses ambiguous defaults, hidden players, missing modules and duplicate choices before setup", async () => {
  const s = await startShell(false, true);
  const before = (await s.run("shell.namedInspect")).evidence;
  const refused = async (check: string) => {
    assert.deepEqual(await s.run("shell.namedInspect"), {
      kind: "refused",
      reason: "unavailable",
      check,
    });
    assert.equal((await s.run("shell.namedApply", before)).kind, "refused");
  };
  s.defaults.push({ Domain: "DistantLandsMapSizes", DefaultPlayers: 8 });
  await refused("size-defaults");
  s.defaults.reverse();
  await refused("size-defaults");
  s.defaults.shift();
  const standard = s.defaults.pop();
  assert.ok(standard);
  await refused("size-defaults");
  s.defaults.push({ ...standard, DefaultPlayers: 0 });
  await refused("size-defaults");
  s.defaults[0] = standard;
  s.game.hiddenPlayerCount = 1;
  await refused("participating-slots");
  s.game.hiddenPlayerCount = 0;
  s.installed[0].enabled = false;
  await refused("modules");
  s.installed[0].enabled = true;
  s.parameter.domain.possibleValues.push({ value: installedSetup.mapScript, invalidReason: 0 });
  await refused("map-eligibility");
  assert.deepEqual(s.calls, []);
});

async function waiting() {
  const f = await withRestart();
  f.ui.getGameLoadingState = () => f.states.WaitingForUIReady;
  const settings = Object.assign(f.settings, { skipStartButton: false });
  const automation = { isActive: false };
  const benchmark = { isRunning: (): boolean => false };
  Object.assign(f.sandbox, { Automation: automation, Benchmark: { Game: benchmark } });
  runInContext("class Loading { static isLoaded = true; }", f.sandbox);
  // The load screen need not have an action panel, a usable grid or turn controls.
  Object.defineProperty(f.sandbox, "GameplayMap", {
    get() {
      throw new Error("Grid unavailable on the load screen");
    },
  });
  delete f.sandbox.document.querySelector;
  delete f.sandbox.GameContext.hasSentTurnComplete;
  Object.assign(f.ui, {
    notifyUIReady(...args: unknown[]) {
      f.calls.push("begin");
      assert.equal(this, f.ui);
      assert.deepEqual(args, []);
    },
  });
  const observe = () => f.ask("beginObserve");
  const send = (expected: unknown, requestId = "begin-1") =>
    f.ask("beginSend", { expected }, undefined, requestId);
  return { ...f, settings, automation, benchmark, observe, send };
}

test("passive game status recognizes manual waiting without a panel, listeners or a Begin send", async () => {
  const f = await waiting();
  Object.assign(f.sandbox, { engine: { on: () => f.calls.push("listen") } });
  const read = () => f.ask("sessionObserve");
  const evidence = {
    loadingState: "WaitingForUIReady",
    viewer: { kind: "participant", playerId: 0, turn: 41 },
  };
  assert.deepEqual((await read()).evidence, { ...evidence, manualBegin: true });
  f.settings.skipStartButton = true;
  assert.deepEqual((await read()).evidence, evidence);
  f.settings.skipStartButton = false;
  assert.deepEqual(f.calls, []);
  assert.equal((await f.send((await f.observe()).evidence)).kind, "dispatched");
  assert.deepEqual((await read()).evidence, evidence);
  assert.deepEqual(f.calls, ["begin"]);
});

test("game status keeps loading through missing viewer evidence and requires an explicit observer", async () => {
  const f = await withSummary();
  const read = () => f.ask("sessionObserve");
  Object.assign(f.ui, { isInLoading: () => false });
  const facts = { loadingState: "GameStarted", inLoading: false };
  assert.deepEqual((await read()).evidence, {
    ...facts,
    viewer: { kind: "participant", playerId: 0, turn: 41 },
  });
  for (const id of [1, f.ids.NO_PLAYER]) {
    f.viewer.localObserverID = id;
    assert.deepEqual((await read()).evidence, facts);
  }
  f.viewer.localObserverID = f.ids.OBSERVER_ID;
  assert.deepEqual((await read()).evidence, { ...facts, viewer: { kind: "observer" } });
  f.ids.NO_PLAYER = f.ids.OBSERVER_ID;
  assert.deepEqual((await read()).evidence, facts);
  Object.defineProperty(f.sandbox, "Players", {
    get() {
      throw new Error("unavailable");
    },
  });
  assert.deepEqual((await read()).evidence, facts);
  f.setActive(false);
  f.ui.getGameLoadingState = () => f.states.WaitingToStart;
  assert.deepEqual((await read()).evidence, { loadingState: "WaitingToStart", inLoading: false });
  delete f.sandbox.UIGameLoadingState;
  assert.deepEqual((await read()).evidence, { inLoading: false });
  assert.deepEqual(f.calls, []);
});

test("game session discards a changed loading state and never carries waiting across boot changes", async () => {
  const f = await waiting();
  let count = 0;
  f.ui.getGameLoadingState = () =>
    ++count === 1 ? f.states.WaitingForUIReady : f.states.GameStarted;
  assert.deepEqual((await f.ask("sessionObserve")).evidence, {
    viewer: { kind: "participant", playerId: 0, turn: 41 },
  });
  f.ui.getGameLoadingState = () => {
    f.sandbox.document = {};
    return f.states.GameStarted;
  };
  assert.deepEqual(await f.ask("sessionObserve"), summaryUnavailable);
  assert.deepEqual(f.calls, []);
});

test("manual Begin observes the local waiting participant without turn controls and dispatches once", async () => {
  const f = await waiting();
  const { evidence } = await f.observe();
  assert.deepEqual(evidence, {
    playerId: 0,
    observerId: 0,
    turn: 41,
    mapScript,
    loadingState: "WaitingForUIReady",
  });
  assert.deepEqual(f.calls, []);
  assert.deepEqual(await f.ask("beginSend", { expected: evidence }, "prior"), { kind: "replaced" });
  const replies = await Promise.all([f.send(evidence), f.send(evidence)]);
  assert.deepEqual(replies.map((x) => x.kind).sort(), ["dispatched", "indeterminate"]);
  assert.deepEqual(await f.send(evidence, "other"), { kind: "refused", reason: "blocked" });
  assert.deepEqual(await f.observe(), summaryUnavailable);
  assert.deepEqual(f.calls, ["begin"]);
});

test("manual Begin refuses a changed game, automatic readiness, invalid viewers and unavailable native evidence", async () => {
  type Waiting = Awaited<ReturnType<typeof waiting>>;
  const changes: ((f: Waiting) => void)[] = [
    (f) => {
      f.setActive(false);
    },
    (f) => {
      f.viewer.localObserverID = 1;
    },
    (f) => {
      f.players.isParticipant = () => false;
    },
    (f) => {
      f.autoplay.isActive = true;
    },
    (f) => {
      f.settings.isHotseat = true;
    },
    (f) => {
      f.settings.isNetworkMultiplayer = true;
    },
    (f) => {
      f.settings.skipStartButton = true;
    },
    (f) => {
      f.ui.isInGame = () => false;
    },
    (f) => {
      f.ui.isMultiplayer = () => true;
    },
    (f) => {
      f.ui.getGameLoadingState = () => f.states.WaitingToStart;
    },
    (f) => {
      f.ui.getGameLoadingState = () => f.states.GameStarted;
    },
    (f) => {
      f.automation.isActive = true;
    },
    (f) => {
      f.benchmark.isRunning = () => true;
    },
    (f) => {
      runInContext("Loading.isLoaded = false", f.sandbox);
    },
    (f) => {
      delete f.sandbox.Automation;
    },
  ];
  for (const change of changes) {
    const f = await waiting();
    const { evidence } = await f.observe();
    change(f);
    assert.deepEqual(await f.observe(), summaryUnavailable);
    assert.deepEqual(await f.send(evidence), summaryUnavailable);
    assert.deepEqual(f.calls, []);
  }
  const f = await waiting();
  const { evidence } = await f.observe();
  f.configured.script = "another.js";
  assert.deepEqual(await f.send(evidence), { kind: "refused", reason: "changed" });
  Object.defineProperty(f.ui, "notifyUIReady", {
    get() {
      f.sandbox.document = {};
      return () => f.calls.push("stale");
    },
  });
  assert.deepEqual(await f.send(evidence), summaryUnavailable);
  assert.deepEqual(f.calls, []);
});

for (const action of ["begin", "restart"] as const) {
  test(`${action} distinguishes void and true and consumes even an uncertain call`, async () => {
    for (const [result, receipt] of [
      [undefined, { kind: "dispatched" }],
      [true, { kind: "dispatched", returned: true }],
      [false, { kind: "indeterminate" }],
      [1, { kind: "indeterminate" }],
      [new Error("after call"), { kind: "indeterminate" }],
    ] as const) {
      const f = action === "begin" ? await waiting() : await withRestart();
      const { evidence } = await f.observe();
      const invoke = () => {
        f.calls.push(action);
        if (result instanceof Error) throw result;
        return result;
      };
      if (action === "restart") f.network.restartGame = invoke;
      else Object.assign(f.ui, { notifyUIReady: invoke });
      assert.deepEqual(await f.send(evidence), receipt);
      assert.deepEqual(await f.send(evidence), { kind: "indeterminate" });
      assert.deepEqual(f.calls, [action]);
    }
  });
}

async function reviewedGame(reply: () => unknown = () => Promise.resolve()) {
  const f = await withRestart();
  f.settings.previousAgeCount = 2;
  f.settings.isSavedGame = true;
  const ui = Object.assign(f.ui, { isInLoading: (): boolean => false });
  const handlers = new Map<string, () => void>();
  const engine = {
    isAttached: true,
    on(event: string, invalidate: () => void) {
      assert.equal(handlers.has(event), false);
      handlers.set(event, invalidate);
    },
    off(event: string, invalidate: () => void) {
      if (handlers.get(event) === invalidate) handlers.delete(event);
    },
    call(...args: unknown[]) {
      f.calls.push("menu");
      assert.equal(this, engine);
      assert.deepEqual(args, ["exitToMainMenu"]);
      return reply();
    },
  };
  const online = {
    LiveEvent: { getLiveEventGameFlag: (): boolean => false },
    Metaprogression: { isPlayingActiveEvent: (): boolean => false },
  };
  const automation = { isActive: false };
  Object.assign(f.sandbox, {
    setTimeout,
    clearTimeout,
    engine,
    Online: online,
    Automation: automation,
  });
  delete f.sandbox.Configuration.getMap;
  delete f.sandbox.GameplayMap;
  delete f.sandbox.document.querySelector;
  const observe = () => f.ask("returnToMenuObserve");
  const send = (expected: unknown, requestId = "leave", boot?: string) =>
    f.ask("returnToMenuSend", { expected }, boot, requestId);
  return { ...f, ui, engine, automation, online, handlers, observe, send };
}

const reviewed = { playerId: 0, observerId: 0, turn: 41, loadingState: "GameStarted" };

test("explicit return requests the menu once from a reviewed saved later-age game without map, panel or follow-up", async () => {
  const f = await reviewedGame();
  assert.deepEqual(await f.send(reviewed), summaryUnavailable);
  assert.deepEqual(await f.observe(), { kind: "observed", evidence: reviewed });
  assert.deepEqual(await f.observe(), { kind: "observed", evidence: reviewed });
  assert.equal(f.handlers.size, 3);
  assert.deepEqual(await f.send(reviewed, "leave", "older"), { kind: "replaced" });
  assert.deepEqual(f.calls, []);
  const replies = await Promise.all([f.send(reviewed), f.send(reviewed)]);
  assert.deepEqual(replies.map((r) => r.kind).sort(), ["dispatched", "indeterminate"]);
  assert.deepEqual(await f.send(reviewed, "other"), { kind: "refused", reason: "blocked" });
  assert.deepEqual(await f.observe(), summaryUnavailable);
  assert.deepEqual(f.calls, ["menu"]);
});

test("a loading edge, another game start or unload revokes even the same boot, participant and turn", async () => {
  for (const event of ["UIGameLoadingStateChanged", "BeforeUnload", "GameStarted"]) {
    const f = await reviewedGame();
    const { evidence } = await f.observe();
    f.handlers.get(event)?.();
    assert.deepEqual(await f.observe(), summaryUnavailable);
    assert.deepEqual(await f.send(evidence), summaryUnavailable);
    assert.equal(f.handlers.size, 0);
    assert.deepEqual(f.calls, []);
  }
});

test("a new player, changed progress or ineligible game cannot receive a prior confirmation", async () => {
  type Game = Awaited<ReturnType<typeof reviewedGame>>;
  const change: ((f: Game) => void)[] = [
    (f) => {
      f.game.turn++;
    },
    (f) => {
      f.viewer.localPlayerID = f.viewer.localObserverID = 1;
      f.players.isParticipant = () => true;
    },
    (f) => {
      f.viewer.localObserverID = 1;
    },
    (f) => {
      f.settings.isHotseat = true;
    },
    (f) => {
      f.settings.isNetworkMultiplayer = true;
    },
    (f) => {
      f.ui.isMultiplayer = () => true;
    },
    (f) => {
      f.ui.isInLoading = () => true;
    },
    (f) => {
      f.ui.getGameLoadingState = () => f.states.WaitingToStart;
    },
    (f) => {
      f.setActive(false);
    },
    (f) => {
      f.autoplay.isActive = true;
    },
    (f) => {
      f.automation.isActive = true;
    },
    (f) => {
      f.sandbox.Benchmark = { Game: { isRunning: () => true } };
    },
    (f) => {
      f.engine.isAttached = false;
    },
    (f) => {
      f.sandbox.Game = { turn: 41 };
    },
    (f) => {
      f.sandbox.engine = { ...f.engine };
    },
    (f) => {
      f.online.LiveEvent.getLiveEventGameFlag = () => true;
    },
    (f) => {
      f.online.Metaprogression.isPlayingActiveEvent = () => true;
    },
    (f) => {
      delete f.sandbox.Online;
    },
    (f) => {
      delete f.sandbox.setTimeout;
    },
  ];
  for (const apply of change) {
    const f = await reviewedGame();
    const { evidence } = await f.observe();
    apply(f);
    assert.equal((await f.send(evidence)).kind, "refused", String(apply));
    assert.deepEqual(f.calls, []);
  }
});

test("unload during the native call leaves a late fulfillment indeterminate", async () => {
  let finish = () => {};
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const f = await reviewedGame(() => pending);
  const { evidence } = await f.observe();
  const result = f.send(evidence);
  await settle();
  assert.deepEqual(f.calls, ["menu"]);
  f.handlers.get("BeforeUnload")?.();
  finish();
  assert.deepEqual(await result, { kind: "indeterminate" });
  assert.deepEqual(await f.send(evidence), { kind: "indeterminate" });
  assert.deepEqual(f.calls, ["menu"]);
});

test("return observes one bounded Cohtml promise and never infers arrival or retries", async () => {
  for (const [reply, expected] of [
    [() => Promise.resolve(true), { kind: "dispatched", returned: true }],
    [() => Promise.resolve(false), { kind: "indeterminate" }],
    [() => Promise.resolve(1), { kind: "indeterminate" }],
    [() => undefined, { kind: "indeterminate" }],
    [() => true, { kind: "indeterminate" }],
    [
      () => {
        throw new Error("sent");
      },
      { kind: "indeterminate" },
    ],
    [() => Promise.reject(new Error("No handler registered")), { kind: "indeterminate" }],
  ] as const) {
    const f = await reviewedGame(reply);
    const { evidence } = await f.observe();
    assert.deepEqual(await f.send(evidence), expected);
    assert.deepEqual(await f.send(evidence), { kind: "indeterminate" });
    assert.deepEqual(f.calls, ["menu"]);
  }
  let finish = () => {};
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const f = await reviewedGame(() => pending);
  f.sandbox.setTimeout = (expire: () => void) => setTimeout(expire, 0);
  const { evidence } = await f.observe();
  assert.deepEqual(await f.send(evidence), { kind: "indeterminate" });
  finish();
  await settle();
  assert.deepEqual(await f.send(evidence), { kind: "indeterminate" });
  assert.deepEqual(f.calls, ["menu"]);
});
