import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer, type Socket } from "node:net";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";

type StartReplyHook = () => Promise<void | "withhold">;

/** Only the App UI globals and the other end of the Tuner socket are synthetic. */
export async function controllerPeer() {
  const code = await readFile(
    new URL("../../../civ7-controller-mod/dist/mod/ui/game.js", import.meta.url),
    "utf8"
  );
  const calls: [string, number | boolean][] = [];
  const gameContext = { localPlayerID: 0, hasSentTurnComplete: () => false };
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
  const game = { turn: 41 };
  let gameActive = true;
  async function boot() {
    const context = createContext({
      Autoplay: autoplay,
      Game: game,
      GameContext: gameContext,
      document: {
        querySelector: () =>
          autoplay.isActive
            ? null
            : {
                maybeComponent: { canEndTurn: () => true, canUnreadyTurn: () => false },
                querySelector: () => ({ classList: { contains: () => false } }),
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
  const sockets = new Set<Socket>();
  let connections = 0;
  let reboot = false;
  let malformedPing = false;
  let observesUntilFault = 0;
  let loseReply = false;
  let beforeDiscoveryReply: (() => Promise<void>) | undefined;
  let beforeStartCollection: (() => Promise<void>) | undefined;
  let beforeStartReply: StartReplyHook | undefined;
  let failure: unknown;
  async function answer(message: string, tickets: Map<string, unknown>) {
    if (message === "LSQ:") {
      const check = beforeDiscoveryReply;
      beforeDiscoveryReply = undefined;
      if (check) await check();
      return ["65535", "App UI", "1", "Tuner"].join("\0");
    }
    // App UI serializes immediately. Never await a Controller Promise or evaluate incoming code.
    const begin = "CMD:65535:globalThis.Civ7ControllerV1.begin(";
    const take = "CMD:65535:globalThis.Civ7ControllerV1.take(";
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
      return { raw, requestId: ticket.requestId, disposition: await check() };
    }
    if (loseReply && ticket.operation === "game.autoplayStop") {
      loseReply = false;
      return null;
    }
    return raw;
  }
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
        const reply = await answer(message, tickets);
        if (reply === null) {
          socket.destroy();
          return;
        }
        // Keep reading until the remote close. Unexpected socket errors still fail the fixture.
        if (typeof reply !== "string" && reply.disposition === "withhold") continue;
        const payload = Buffer.from((typeof reply === "string" ? reply : reply.raw) + "\0");
        const header = Buffer.alloc(8);
        header.writeUInt32LE(payload.length, 0);
        header.writeUInt32LE(listener, 4);
        if (typeof reply !== "string") heldStartWrites.push(reply.requestId);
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
    operations,
    ticketBoots,
    heldStartWrites,
    calls,
    connections: () => connections,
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
