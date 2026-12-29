import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer, type Socket } from "node:net";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";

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
      TextEncoder,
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
    return context.Civ7ControllerV1 as (request: unknown) => Promise<unknown>;
  }

  let enter = await boot();
  const operations: string[] = [];
  const sockets = new Set<Socket>();
  let connections = 0;
  let reboot = false;
  let truncatePing = false;
  let loseReply = false;
  let beforeStartReply: (() => Promise<void>) | undefined;
  let failure: unknown;
  async function answer(message: string) {
    if (message === "LSQ:") return ["65535", "App UI", "1", "Tuner"].join("\0");
    // Decode only JSON data from the fixed ingress. Never evaluate incoming commands.
    const prefix = "CMD:65535:globalThis.Civ7ControllerV1(";
    const suffix = ").then(JSON.stringify)";
    assert(message.startsWith(prefix) && message.endsWith(suffix));
    const request = JSON.parse(message.slice(prefix.length, -suffix.length));
    operations.push(request.operation);
    if (reboot && request.operation === "game.autoplayStart") {
      reboot = false;
      enter = await boot();
    }
    const reply = await enter(request);
    if (truncatePing && request.operation === "instance.ping") {
      truncatePing = false;
      // Corrupt the JSON only. Keep the Tuner frame and connection intact.
      return JSON.stringify(reply).slice(0, -1);
    }
    if (beforeStartReply && request.operation === "game.autoplayStart") {
      const check = beforeStartReply;
      beforeStartReply = undefined;
      await check();
    }
    if (loseReply && request.operation === "game.autoplayStop") {
      loseReply = false;
      return null;
    }
    return JSON.stringify(reply);
  }
  async function serve(socket: Socket) {
    let pending = Buffer.alloc(0);
    for await (const chunk of socket) {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 8) {
        const end = 8 + pending.readUInt32LE(0);
        if (pending.length < end) break;
        const listener = pending.readUInt32LE(4);
        const message = pending.subarray(8, end - 1).toString();
        pending = pending.subarray(end);
        const reply = await answer(message);
        if (reply === null) {
          socket.destroy();
          return;
        }
        const payload = Buffer.from(reply + "\0");
        const header = Buffer.alloc(8);
        header.writeUInt32LE(payload.length, 0);
        header.writeUInt32LE(listener, 4);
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
    calls,
    connections: () => connections,
    setGameActive(active: boolean) {
      gameActive = active;
    },
    truncateNextPingReply() {
      truncatePing = true;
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
    beforeNextStartReply(check: () => Promise<void>) {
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
