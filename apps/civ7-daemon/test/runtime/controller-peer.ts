import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer, type Socket } from "node:net";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";

type StartReplyHook = () => Promise<void | "withhold">;

/** Only the App UI globals and the other end of the Tuner socket are synthetic. */
export async function controllerPeer() {
  const { answer, onDiscovery, ...game } = await gameDocument(41);
  return { ...(await appUiPeer(answer, onDiscovery)), ...game };
}

/** A Studio session can replace the shell with this document on the same socket. */
export async function gameDocument(turn: number) {
  const code = await readFile(
    new URL("../../../civ7-controller-mod/dist/mod/ui/game.js", import.meta.url),
    "utf8"
  );
  const calls: [string, number | boolean][] = [];
  const gameContext = { localPlayerID: 0, localObserverID: 0, hasSentTurnComplete: () => false };
  const seeds: { mapSeed?: number; gameSeed?: number } = { mapSeed: 0, gameSeed: -42 };
  let replaceAfterSummary = false;
  let throwAfterActivation = false;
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
      gameContext.localPlayerID = value ? this.observeAsPlayer : this.returnAsPlayer;
      if (value && throwAfterActivation) {
        throwAfterActivation = false;
        throw new Error("Simulated failure after activation");
      }
    },
  };
  const game = { turn };
  const loadingStates = { WaitingForUIReady: 6, WaitingToStart: 7, GameStarted: 8 };
  const begin = { calls: 0, waiting: false, skip: false, loaded: true, panelReads: 0 };
  const restart = { calls: 0, saved: false, multiplayer: false };
  const menu = { calls: 0, loseReply: false, transition: (): void => {} };
  let gameActive = true;
  async function boot() {
    const handlers = new Map<string, () => void>();
    menu.transition = () => handlers.get("UIGameLoadingStateChanged")?.();
    const context = createContext({
      setTimeout,
      clearTimeout,
      engine: {
        isAttached: true,
        on(event: string, listener: () => void) {
          handlers.set(event, listener);
        },
        off(event: string, listener: () => void) {
          if (handlers.get(event) === listener) handlers.delete(event);
        },
        call(...args: unknown[]) {
          assert.deepEqual(args, ["exitToMainMenu"]);
          menu.calls++;
          return Promise.resolve();
        },
      },
      Online: {
        LiveEvent: { getLiveEventGameFlag: () => false },
        Metaprogression: { isPlayingActiveEvent: () => false },
      },
      Autoplay: autoplay,
      Game: game,
      GameContext: gameContext,
      UI: {
        getGameLoadingState: () =>
          begin.waiting ? loadingStates.WaitingForUIReady : loadingStates.GameStarted,
        notifyUIReady() {
          begin.calls++;
        },
        isInGame: () => true,
        isInLoading: () => false,
        isMultiplayer: () => restart.multiplayer,
      },
      UIGameLoadingState: loadingStates,
      Loading: {
        get isLoaded() {
          return begin.loaded;
        },
      },
      Automation: { isActive: false },
      Network: {
        restartGame() {
          restart.calls++;
        },
      },
      Configuration: {
        getMap: () => ({
          script: "{civ7-controller}/maps/studio-run.js",
          mapSeed: seeds.mapSeed,
        }),
        getGame: () => ({
          gameSeed: seeds.gameSeed,
          isSavedGame: restart.saved,
          skipStartButton: begin.skip,
          previousAgeCount: 0,
          isNetworkMultiplayer: false,
          isHotseat: false,
        }),
      },
      GameplayMap: { getGridWidth: () => 84, getGridHeight: () => 54 },
      Players: { isParticipant: (id: number) => id === 0 },
      PlayerIds: { NO_PLAYER: -1, OBSERVER_ID: 63 },
      document: {
        querySelector: () => {
          if (begin.waiting) {
            begin.panelReads++;
            return null;
          }
          return autoplay.isActive
            ? null
            : {
                maybeComponent: { canEndTurn: () => true, canUnreadyTurn: () => false },
                querySelector: () => ({ classList: { contains: () => false } }),
              };
        },
      },
    });
    const script = new SourceTextModule(code, { context });
    await script.link((specifier) => {
      assert.equal(specifier, "/core/ui/context-manager/context-manager.js");
      return new SyntheticModule(
        ["ContextManager"],
        function () {
          this.setExport("ContextManager", { isGameActive: () => gameActive });
        },
        { context }
      );
    });
    await script.evaluate();
    assert.equal(typeof context.Civ7ControllerV1, "function");
    const entry = context.Civ7ControllerV1;
    assert.equal(typeof entry.begin, "function");
    assert.equal(typeof entry.take, "function");
    return entry as { begin(input: unknown): unknown; take(ticket: unknown): unknown };
  }

  let enter = await boot();
  const operations: string[] = [];
  const ticketBoots: string[] = [];
  const heldStartWrites: string[] = [];
  let reboot = false;
  let malformedPing = false;
  let observesUntilFault = 0;
  let loseReply = false;
  let beforeDiscoveryReply: (() => Promise<void>) | undefined;
  let beforeStartCollection: (() => Promise<void>) | undefined;
  let beforeStartReply: StartReplyHook | undefined;
  async function answer(message: string, tickets: Map<string, unknown>) {
    // App UI serializes immediately. Never await a Controller Promise or evaluate incoming code.
    const begin = "globalThis.Civ7ControllerV1.begin(";
    const take = "globalThis.Civ7ControllerV1.take(";
    assert(message.endsWith(")"));
    if (message.startsWith(begin)) {
      const input = JSON.parse(message.slice(begin.length, -1));
      const { operation, realm, requestId } = input.request;
      operations.push(operation);
      if (reboot && operation === "game.autoplayStart") {
        reboot = false;
        enter = await boot();
      }
      const raw = enter.begin(input);
      assert(typeof raw === "string");
      const ticket = JSON.parse(raw);
      assert.deepEqual(ticket, {
        token: input.token,
        operation,
        realm,
        requestId,
        boot: ticket.boot,
      });
      assert(ticket.boot && ticket.token && !tickets.has(ticket.token));
      ticketBoots.push(ticket.boot);
      tickets.set(ticket.token, ticket);
      return raw;
    }
    assert(message.startsWith(take));
    const ticket = JSON.parse(message.slice(take.length, -1));
    assert.deepEqual(tickets.get(ticket.token), ticket);
    const replace =
      ticket.operation === "game.autoplayStart" && autoplay.isActive && beforeStartCollection;
    if (replace) {
      beforeStartCollection = undefined;
      await replace();
    }
    const raw = enter.take(ticket);
    assert(typeof raw === "string");
    const result = JSON.parse(raw);
    if (replace) assert.deepEqual(result, { status: "missing" });
    if (result.status === "pending") {
      assert.deepEqual(result.ticket, ticket);
      return raw;
    }
    tickets.delete(ticket.token);
    if (result.status !== "ready") return raw;
    assert.deepEqual(result.ticket, ticket);
    if (menu.loseReply && ticket.operation === "game.returnToMenuSend") {
      menu.loseReply = false;
      return null;
    }
    if (replaceAfterSummary && ticket.operation === "game.mapSummary") {
      replaceAfterSummary = false;
      enter = await boot();
    }
    if (
      (malformedPing && ticket.operation === "instance.ping") ||
      (ticket.operation === "game.autoplayObserve" &&
        observesUntilFault > 0 &&
        --observesUntilFault === 0)
    ) {
      malformedPing = false;
      // Corrupt just the nested reply. Keep the collection ticket and Tuner frame intact.
      return JSON.stringify({ ...result, reply: {} });
    }
    if (beforeStartReply && ticket.operation === "game.autoplayStart") {
      const check = beforeStartReply;
      beforeStartReply = undefined;
      if ((await check()) === "withhold") return undefined;
      return {
        raw,
        onWrite: () => {
          heldStartWrites.push(ticket.requestId);
        },
      };
    }
    if (loseReply && ticket.operation === "game.autoplayStop") {
      loseReply = false;
      return null;
    }
    return raw;
  }
  return {
    answer,
    async onDiscovery() {
      const check = beforeDiscoveryReply;
      beforeDiscoveryReply = undefined;
      if (check) await check();
    },
    operations,
    ticketBoots,
    heldStartWrites,
    calls,
    seeds,
    restart,
    begin,
    menu,
    advanceTurn() {
      game.turn++;
    },
    replaceBeforeSummaryReply() {
      replaceAfterSummary = true;
    },
    setGameActive(active: boolean) {
      gameActive = active;
    },
    malformNextPingReply() {
      malformedPing = true;
    },
    malformSecondObservationReply() {
      observesUntilFault = 2;
    },
    async replaceDocument() {
      enter = await boot();
    },
    clearObserver() {
      assert(autoplay.isActive);
      gameContext.localPlayerID = -1;
    },
    rebootBeforeStart() {
      reboot = true;
    },
    holdNextDiscovery() {
      const held = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      beforeDiscoveryReply = () => {
        held.resolve();
        return release.promise;
      };
      return { held: held.promise, release: release.resolve };
    },
    beforeNextStartCollection(check: () => Promise<void>) {
      beforeStartCollection = check;
    },
    beforeNextStartReply(check: StartReplyHook) {
      beforeStartReply = check;
    },
    throwAfterNextActivation() {
      throwAfterActivation = true;
    },
    completeTurn() {
      assert(autoplay.isActive && autoplay.turns === 1);
      autoplay.isActive = false;
      autoplay.turns = 0;
      gameContext.localPlayerID = autoplay.returnAsPlayer;
      game.turn++;
    },
    dropStopReply() {
      loseReply = true;
    },
  };
}

/** One loopback listener. Only state discovery and the Tuner wire are simulated here. */
export async function appUiPeer(
  answer: (
    command: string,
    tickets: Map<string, unknown>
  ) => Promise<string | null | undefined | { raw: string; onWrite: () => void }>,
  onDiscovery?: () => Promise<void>
) {
  const sockets = new Set<Socket>();
  let connections = 0;
  let failure: unknown;
  async function serve(socket: Socket) {
    const tickets = new Map<string, unknown>();
    let pending = Buffer.alloc(0);
    for await (const chunk of socket) {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 8) {
        const end = 8 + pending.readUInt32LE(0);
        if (pending.length < end) break;
        const listener = pending.readUInt32LE(4);
        const message = pending.subarray(8, end - 1).toString();
        pending = pending.subarray(end);
        let reply;
        if (message === "LSQ:") {
          await onDiscovery?.();
          reply = ["65535", "App UI", "1", "Tuner"].join("\0");
        } else {
          const prefix = "CMD:65535:";
          assert(message.startsWith(prefix));
          reply = await answer(message.slice(prefix.length), tickets);
        }
        if (reply === null) {
          socket.destroy();
          return;
        }
        // Keep reading until the remote close. Unexpected socket errors still fail the fixture.
        if (reply === undefined) continue;
        const payload = Buffer.from((typeof reply === "string" ? reply : reply.raw) + "\0");
        const header = Buffer.alloc(8);
        header.writeUInt32LE(payload.length, 0);
        header.writeUInt32LE(listener, 4);
        if (typeof reply !== "string") reply.onWrite();
        socket.write(Buffer.concat([header, payload]));
      }
    }
  }
  const server = createServer((socket) => {
    connections++;
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
    void serve(socket).catch((error) => {
      failure = error;
      socket.destroy();
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  return {
    port: address.port,
    connections: () => connections,
    async assertReleased() {
      await Promise.all(
        [...sockets].map((socket) => once(socket, "close", { signal: AbortSignal.timeout(3000) }))
      );
      if (failure) throw failure;
    },
    close() {
      for (const socket of sockets) socket.destroy();
      server.close();
      if (failure) throw failure;
    },
  };
}
