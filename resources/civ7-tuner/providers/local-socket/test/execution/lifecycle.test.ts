import { createServer, type Server, type Socket } from "node:net";

import type { Civ7Tuner } from "@civ7/tuner";
import { localSocketCiv7TunerProvider } from "@civ7/tuner/providers/local-socket";
import { civ7Tuner } from "@civ7/tuner/runtime";
import { defineApp, defineEntrypoint, defineProcessCatalog, startApp } from "@habitat-ai/sdk/app";
import { defineCliTopicPlugin } from "@habitat-ai/sdk/plugins/cli";
import { defineCommand } from "@habitat-ai/sdk/plugins/cli/effect";
import { cliSchema } from "@habitat-ai/sdk/plugins/cli/schema";
import type { LoweredCliCommand } from "@habitat-ai/sdk/runtime/harnesses";
import { defineRuntimeProfile, providerSelection } from "@habitat-ai/sdk/runtime/profiles";
import { requireResource } from "@habitat-ai/sdk/runtime/resources";
import { RuntimeSchema } from "@habitat-ai/sdk/runtime/schema";
import { Effect, Exit, Fiber } from "effect";
import { afterEach, describe, expect, test, vi } from "vitest";

import { acquireLocalSocketCiv7Tuner } from "../../index.js";
import * as transport from "../../socket.js";

type TestServer = Readonly<{
  port: number;
  connections(): number;
  activeConnections(): number;
  finReceived(): boolean;
  finishPeers(): void;
  releaseReplies(): void;
  received(): readonly string[];
  close(): Promise<void>;
}>;

type TestServerOptions = Readonly<{
  closeAfterFirstCommandWithoutResponse?: boolean;
  endAfterFirstCommand?: boolean;
  holdFinOpen?: boolean;
  holdReplies?: readonly string[];
  reconnectedStateId?: string;
  silentCommands?: readonly string[];
}>;

const openServers: Array<() => Promise<void>> = [];

afterEach(async () => {
  await Promise.all(openServers.splice(0).map((close) => close()));
});

describe("managed local-socket Civ7 Tuner", () => {
  test("starts, inspects and stops an unused binding without opening a socket", async () => {
    const server = await startServer();
    const host = await managedHost(server.port)();
    const [first, second] = await host.inspect().finally(host.stop);
    expect(first).toBe(second);
    expect(first.inspect()).toMatchObject({ connected: false, connectionEpoch: 0 });
    const refused = await Effect.runPromise(Effect.flip(first.queryStates()));
    expect(refused).toMatchObject({ reason: "connection-lost", operation: "query-states" });
    expect(server.connections()).toBe(0);
  });

  test("shares concurrent first reads, reconnects after reset and retires only the stopped binding", async () => {
    const server = await startServer();
    const start = managedHost(server.port);
    const host = await start();
    try {
      const [first, second] = await host.inspect();
      expect(first).toBe(second);
      expect(first.inspect()).toMatchObject({ connected: false, connectionEpoch: 0 });
      expect(server.connections()).toBe(0);
      const reads = await Promise.all(
        [first, second].map((tuner) => Effect.runPromise(tuner.queryStates()))
      );
      expect(reads[0]).toContainEqual({ id: "65535", name: "App UI" });
      expect(reads[1]).toEqual(reads[0]);
      expect(server.connections()).toBe(1);
      await Effect.runPromise(first.reset());
      expect(second.inspect()).toMatchObject({ connected: false, connectionEpoch: 1 });
      const result = await Effect.runPromise(second.execute({ command: "after-reset" }));
      expect(result).toMatchObject({ connectionEpoch: 2, output: ["null"] });

      const sibling = await start();
      try {
        const [other] = await sibling.inspect();
        expect(other).not.toBe(first);
        await Effect.runPromise(other.queryStates());
        await host.stop();
        await waitUntil(() => server.activeConnections() === 1);
        expect(first.inspect()).toMatchObject({ connected: false, connectionEpoch: 2 });
        const failure = await Effect.runPromise(Effect.flip(second.execute({ command: "never" })));
        expect(failure).toMatchObject({
          reason: "connection-lost",
          dispatchStatus: "not-dispatched",
        });
        expect(await Effect.runPromise(Effect.flip(first.reset()))).toMatchObject({
          operation: "reset",
          reason: "connection-lost",
        });
        await Effect.runPromise(other.queryStates());
        expect(other.inspect()).toMatchObject({ connected: true, connectionEpoch: 1 });
        expect(server.connections()).toBe(3);
        expect(server.received()).toEqual([
          "LSQ:",
          "LSQ:",
          "LSQ:",
          "CMD:65535:after-reset",
          "LSQ:",
          "LSQ:",
        ]);
      } finally {
        await sibling.stop();
      }
    } finally {
      await host.stop();
    }
    await waitUntil(() => server.activeConnections() === 0);
  });

  test("waits for pending socket retirement before host stop completes", async () => {
    const server = await startServer({ holdFinOpen: true });
    const host = await managedHost(server.port)();
    try {
      const [tuner] = await host.inspect();
      await Effect.runPromise(tuner.queryStates());
      const reset = Effect.runPromise(tuner.reset());
      await waitUntil(() => server.finReceived());
      let settled = false;
      const stopped = host.stop().then(() => {
        settled = true;
      });
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(settled).toBe(false);
      server.finishPeers();
      await Promise.all([reset, stopped]);
      await waitUntil(() => server.activeConnections() === 0);
      expect(server.connections()).toBe(1);
    } finally {
      server.finishPeers();
      await host.stop();
    }
  });
});

describe("local-socket Civ7 Tuner lifecycle", () => {
  test("acquires one ready session and releases it with a graceful FIN", async () => {
    const server = await startServer();
    const acquisition = acquireLocalSocketCiv7Tuner({
      host: "127.0.0.1",
      port: server.port,
      env: {},
    });
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      expect(tuner.inspect()).toMatchObject({ connected: true, connectionEpoch: 1 });
      const states = yield* tuner.queryStates();
      const command = yield* tuner.execute({ command: "1 + 1" });
      return { states, command, status: tuner.inspect() };
    });
    const scoped = Effect.scoped(program);
    const result = await Effect.runPromise(scoped);

    await waitUntil(() => server.finReceived());
    expect(result).toMatchObject({
      states: [
        { id: "65535", name: "App UI" },
        { id: "1", name: "Tuner" },
      ],
      command: {
        connectionEpoch: 1,
        state: { id: "65535", name: "App UI" },
        output: ["null"],
      },
      status: { connected: true, connectionEpoch: 1 },
    });
    expect(server.connections()).toBe(1);
    expect(server.received()).toEqual(["LSQ:", "LSQ:", "CMD:65535:1 + 1"]);
    expect(server.finReceived()).toBe(true);
  });

  test("reconnects after reset but refuses escaped operations after scope release", async () => {
    const server = await startServer();
    const acquisition = acquireLocalSocketCiv7Tuner({
      host: "127.0.0.1",
      port: server.port,
      env: {},
    });
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      yield* tuner.reset();
      const states = yield* tuner.queryStates();
      return { tuner, states, status: tuner.inspect() };
    });
    const { tuner, states, status } = await Effect.runPromise(Effect.scoped(program));

    expect(states).toContainEqual({ id: "65535", name: "App UI" });
    expect(status).toMatchObject({ connected: true, connectionEpoch: 2 });
    await waitUntil(() => server.activeConnections() === 0);
    const queryFailure = await Effect.runPromise(Effect.flip(tuner.queryStates()));
    const executionFailure = await Effect.runPromise(
      Effect.flip(tuner.execute({ command: "after-release" }))
    );
    const resetFailure = await Effect.runPromise(Effect.flip(tuner.reset()));

    expect(queryFailure).toMatchObject({
      _tag: "Civ7TunerFailure",
      operation: "query-states",
      reason: "connection-lost",
    });
    expect(executionFailure).toMatchObject({
      _tag: "Civ7TunerFailure",
      operation: "execute",
      reason: "connection-lost",
      dispatchStatus: "not-dispatched",
    });
    expect(resetFailure).toMatchObject({
      _tag: "Civ7TunerFailure",
      operation: "reset",
      reason: "connection-lost",
    });
    expect(tuner.inspect()).toMatchObject({ connected: false, connectionEpoch: 2 });
    expect(server.connections()).toBe(2);
    expect(server.activeConnections()).toBe(0);
    expect(server.received()).toEqual(["LSQ:"]);
  });

  test("drains a pending reconnect without installing or dispatching after scope release", async () => {
    const server = await startServer();
    const acquisition = acquireLocalSocketCiv7Tuner({
      host: "127.0.0.1",
      port: server.port,
      env: {},
    });
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      yield* tuner.reset();
      const query = Effect.runPromise(Effect.flip(tuner.queryStates()));
      yield* Effect.promise(() => Promise.resolve());
      return { tuner, query };
    });
    const { tuner, query } = await Effect.runPromise(Effect.scoped(program));
    const failure = await query;

    expect(failure).toMatchObject({
      _tag: "Civ7TunerFailure",
      operation: "query-states",
      reason: "connection-lost",
    });
    expect(tuner.inspect()).toMatchObject({ connected: false, connectionEpoch: 1 });
    expect(server.received()).toEqual([]);
    expect(server.connections()).toBe(2);
    await waitUntil(() => server.activeConnections() === 0);
  });

  test("joins an in-flight reset retirement before completing an aborted owning scope", async () => {
    const server = await startServer({ holdFinOpen: true });
    const acquisition = acquireLocalSocketCiv7Tuner({
      host: "127.0.0.1",
      port: server.port,
      env: {},
    });
    const controller = new AbortController();
    const resets: Promise<void>[] = [];
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      resets.push(Effect.runPromise(tuner.reset()));
      return yield* Effect.never;
    });
    let settled = false;
    const completion = Effect.runPromiseExit(Effect.scoped(program), {
      signal: controller.signal,
    }).then((exit) => {
      settled = true;
      return exit;
    });

    try {
      await waitUntil(() => server.finReceived());
      expect(server.activeConnections()).toBe(1);
      controller.abort();
      await new Promise<void>((resolve) => setImmediate(resolve));

      expect(settled).toBe(false);
      expect(server.activeConnections()).toBe(1);
      server.finishPeers();
      const exit = await completion;
      await Promise.all(resets);

      expect(exit._tag).toBe("Failure");
      expect(server.connections()).toBe(1);
      expect(server.received()).toEqual([]);
      await waitUntil(() => server.activeConnections() === 0);
    } finally {
      controller.abort();
      server.finishPeers();
      await completion;
      await Promise.all(resets);
    }
  });

  test("interrupts during reconnect before writing discovery or command", async () => {
    const server = await startServer();
    const program = Effect.gen(function* () {
      const tuner = yield* acquireLocalSocketCiv7Tuner({
        host: "127.0.0.1",
        port: server.port,
        env: {},
      });
      yield* tuner.reset();
      const controller = new AbortController();
      const exit = Effect.runPromiseExit(tuner.execute({ command: "never" }), {
        signal: controller.signal,
      });
      controller.abort();
      const sibling = yield* tuner.execute({ command: "sibling" });
      return { exit: yield* Effect.promise(() => exit), sibling };
    });
    const { exit, sibling } = await Effect.runPromise(Effect.scoped(program));

    expect(Exit.hasInterrupts(exit)).toBe(true);
    expect(server.received()).toEqual(["LSQ:", "CMD:65535:sibling"]);
    expect(sibling.connectionEpoch).toBe(2);
    expect(server.connections()).toBe(2);
  });

  test("interrupts held discovery without dispatching or disturbing a sibling", async () => {
    const server = await startServer({ holdReplies: ["LSQ:"] });
    const program = Effect.gen(function* () {
      const tuner = yield* acquireLocalSocketCiv7Tuner({
        host: "127.0.0.1",
        port: server.port,
        env: {},
      });
      const cancelled = yield* Effect.forkChild(tuner.execute({ command: "never" }));
      const sibling = yield* Effect.forkChild(tuner.execute({ command: "sibling" }));
      yield* Effect.promise(() => waitUntil(() => server.received().length === 2));
      yield* Fiber.interrupt(cancelled);
      server.releaseReplies();
      return { interrupted: yield* Fiber.await(cancelled), result: yield* Fiber.join(sibling) };
    });
    const { interrupted, result } = await Effect.runPromise(Effect.scoped(program));

    await waitUntil(() => server.finReceived() && server.activeConnections() === 0);
    expect(Exit.hasInterrupts(interrupted)).toBe(true);
    expect(server.received()).toEqual(["LSQ:", "LSQ:", "CMD:65535:sibling"]);
    expect(result).toMatchObject({ connectionEpoch: 1, output: ["null"] });
    expect(server.connections()).toBe(1);
  });

  test("reset during discovery refuses the old command and rediscovers the next state", async () => {
    const server = await startServer({ holdReplies: ["LSQ:"], reconnectedStateId: "42" });
    const program = Effect.gen(function* () {
      const tuner = yield* acquireLocalSocketCiv7Tuner({
        host: "127.0.0.1",
        port: server.port,
        env: {},
      });
      const pending = yield* Effect.forkChild(Effect.flip(tuner.execute({ command: "never" })));
      yield* Effect.promise(() => waitUntil(() => server.received().length === 1));
      yield* tuner.reset();
      const failure = yield* Fiber.join(pending);
      const next = yield* Effect.forkChild(tuner.execute({ command: "next" }));
      yield* Effect.promise(() => waitUntil(() => server.received().length === 2));
      server.releaseReplies();
      return { failure, result: yield* Fiber.join(next) };
    });
    const { failure, result } = await Effect.runPromise(Effect.scoped(program));

    expect(failure).toMatchObject({
      operation: "execute",
      reason: "connection-lost",
      dispatchStatus: "not-dispatched",
    });
    expect(failure.connectionEpoch).toBeUndefined();
    expect(result).toMatchObject({ connectionEpoch: 2, state: { id: "42" }, output: ["null"] });
    expect(server.received()).toEqual(["LSQ:", "LSQ:", "CMD:42:next"]);
    expect(server.connections()).toBe(2);
  });

  test("retires the interrupted write timer and ignores its late reply", async () => {
    const server = await startServer({ holdReplies: ["CMD:65535:once"] });
    const program = Effect.gen(function* () {
      const tuner = yield* acquireLocalSocketCiv7Tuner({
        host: "127.0.0.1",
        port: server.port,
        env: {},
      });
      const cancelled = yield* Effect.forkChild(tuner.execute({ command: "once", timeoutMs: 100 }));
      yield* Effect.promise(() => waitUntil(() => server.received().includes("CMD:65535:once")));
      yield* Fiber.interrupt(cancelled);
      const interrupted = yield* Fiber.await(cancelled);
      yield* Effect.sleep(120);
      server.releaseReplies();
      const sibling = yield* tuner.execute({ command: "sibling" });
      return { interrupted, sibling, status: tuner.inspect() };
    });
    const { interrupted, sibling, status } = await Effect.runPromise(Effect.scoped(program));

    expect(Exit.hasInterrupts(interrupted)).toBe(true);
    expect(status.totalResponseTimeouts).toBe(0);
    expect(sibling).toMatchObject({ connectionEpoch: 1, output: ["null"] });
    expect(server.received()).toEqual(["LSQ:", "CMD:65535:once", "LSQ:", "CMD:65535:sibling"]);
    expect(server.connections()).toBe(1);
  });

  test("multiplexes a concurrent command burst over one acquired connection", async () => {
    const server = await startServer();
    const acquisition = acquireLocalSocketCiv7Tuner({
      host: "127.0.0.1",
      port: server.port,
      env: {},
    });
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      const requests = Array.from({ length: 8 }, (_, index) =>
        tuner.execute({ command: `burst-${index}` })
      );
      const executions = Effect.all(requests, { concurrency: "unbounded" });
      const results = yield* executions;
      expect(results).toHaveLength(8);
      expect(tuner.inspect()).toMatchObject({ connected: true, connectionEpoch: 1 });
    });
    const scoped = Effect.scoped(program);
    await Effect.runPromise(scoped);

    expect(server.connections()).toBe(1);
  });

  test("preserves a not-dispatched refusal for invalid commands", async () => {
    const server = await startServer();
    const acquisition = acquireLocalSocketCiv7Tuner({
      host: "127.0.0.1",
      port: server.port,
      env: {},
    });
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      const execution = tuner.execute({ command: "  " });
      return yield* Effect.flip(execution);
    });
    const scoped = Effect.scoped(program);
    const failure = await Effect.runPromise(scoped);

    expect(failure).toMatchObject({
      _tag: "Civ7TunerFailure",
      operation: "execute",
      reason: "command-invalid",
      dispatchStatus: "not-dispatched",
    });
    expect(failure.connectionEpoch).toBeUndefined();
    expect(server.received()).toEqual([]);
  });

  test("falls through configured hosts while acquiring one ready session", async () => {
    const server = await startServer();
    const acquisition = acquireLocalSocketCiv7Tuner({
      hosts: ["127.0.0.2", "127.0.0.1"],
      port: server.port,
      timeoutMs: 100,
      env: {},
    });
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      return yield* tuner.queryStates();
    });
    const scoped = Effect.scoped(program);
    const states = await Effect.runPromise(scoped);

    expect(states).toContainEqual({ id: "65535", name: "App UI" });
    expect(server.connections()).toBe(1);
  });

  test("reconnects a later command after the peer retires the prior connection", async () => {
    const server = await startServer({ endAfterFirstCommand: true });
    const acquisition = acquireLocalSocketCiv7Tuner({
      host: "127.0.0.1",
      port: server.port,
      env: {},
    });
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      const first = yield* tuner.execute({ command: "first" });
      yield* Effect.promise(() => waitUntil(() => !tuner.inspect().connected));
      const second = yield* tuner.execute({ command: "second" });
      return { first, second, status: tuner.inspect() };
    });
    const scoped = Effect.scoped(program);
    const result = await Effect.runPromise(scoped);

    expect(result.first.output).toEqual(["null"]);
    expect(result.second.output).toEqual(["null"]);
    expect(result.first.state).toEqual(result.second.state);
    expect(result.first.connectionEpoch).toBe(1);
    expect(result.second.connectionEpoch).toBe(2);
    expect(result.status).toMatchObject({ connected: true, connectionEpoch: 2 });
    expect(server.connections()).toBe(2);
    expect(server.received()).toEqual(["LSQ:", "CMD:65535:first", "LSQ:", "CMD:65535:second"]);
  });

  test("refuses a decision bound to a retired connection even if the state ID is reused", async () => {
    const server = await startServer({ endAfterFirstCommand: true });
    const program = Effect.gen(function* () {
      const tuner = yield* acquireLocalSocketCiv7Tuner({
        host: "127.0.0.1",
        port: server.port,
        env: {},
      });
      const original = yield* tuner.execute({ command: "inspect" });
      yield* Effect.promise(() => waitUntil(() => !tuner.inspect().connected));
      const refused = yield* Effect.flip(
        tuner.execute({ command: "stale", expectedConnectionEpoch: original.connectionEpoch })
      );
      const verified = yield* tuner.execute({ command: "verify" });
      const current = yield* tuner.execute({
        command: "current",
        expectedConnectionEpoch: verified.connectionEpoch,
      });
      return { original, refused, current };
    });
    const { original, refused, current } = await Effect.runPromise(Effect.scoped(program));

    expect(refused).toMatchObject({ dispatchStatus: "not-dispatched", reason: "connection-lost" });
    expect(refused.connectionEpoch).toBeUndefined();
    expect(current.state).toEqual(original.state);
    expect(current.connectionEpoch).not.toBe(original.connectionEpoch);
    expect(server.received().filter((frame) => frame.startsWith("CMD:"))).toEqual([
      "CMD:65535:inspect",
      "CMD:65535:verify",
      "CMD:65535:current",
    ]);
  });

  test("reports indeterminate dispatch when the peer closes after a command write", async () => {
    const server = await startServer({ closeAfterFirstCommandWithoutResponse: true });
    const acquisition = acquireLocalSocketCiv7Tuner({
      host: "127.0.0.1",
      port: server.port,
      env: {},
    });
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      const failure = yield* Effect.flip(tuner.execute({ command: "maybe-applied" }));
      const next = yield* tuner.execute({ command: "next" });
      return { failure, next };
    });
    const scoped = Effect.scoped(program);
    const { failure, next } = await Effect.runPromise(scoped);

    expect(failure).toMatchObject({
      _tag: "Civ7TunerFailure",
      operation: "execute",
      reason: "connection-lost",
      dispatchStatus: "indeterminate",
      connectionEpoch: 1,
    });
    expect(next.connectionEpoch).toBe(2);
    expect(server.received()).toEqual([
      "LSQ:",
      "CMD:65535:maybe-applied",
      "LSQ:",
      "CMD:65535:next",
    ]);
    expect(server.connections()).toBe(2);
  });

  test("retires a text-mode socket without replaying a dispatched command", async () => {
    const server = await startServer({ holdReplies: ["CMD:65535:maybe-applied"] });
    const endpoint = { host: "127.0.0.1", port: server.port };
    const client = await transport.openSocket({ ...endpoint, timeoutMs: 1_000 });
    const open = vi.spyOn(transport, "openSocket").mockResolvedValueOnce(client);
    try {
      const program = Effect.gen(function* () {
        const tuner = yield* acquireLocalSocketCiv7Tuner({ ...endpoint, env: {} });
        const pending = yield* Effect.forkChild(
          Effect.flip(tuner.execute({ command: "maybe-applied" }))
        );
        yield* Effect.promise(() =>
          waitUntil(() => server.received().includes("CMD:65535:maybe-applied"))
        );
        client.setEncoding("utf8");
        server.releaseReplies();
        const failure = yield* Fiber.join(pending);
        const retired = client.destroyed && !tuner.inspect().connected;
        const next = yield* tuner.execute({ command: "next" });
        return { failure, retired, next };
      });
      const { failure, retired, next } = await Effect.runPromise(Effect.scoped(program));

      expect(failure).toMatchObject({
        operation: "execute",
        reason: "connection-failed",
        dispatchStatus: "indeterminate",
        connectionEpoch: 1,
      });
      expect(retired).toBe(true);
      expect(next.connectionEpoch).toBe(2);
      expect(server.received()).toEqual([
        "LSQ:",
        "CMD:65535:maybe-applied",
        "LSQ:",
        "CMD:65535:next",
      ]);
    } finally {
      open.mockRestore();
      client.destroy();
    }
  });

  test("tracks response timeouts and clears only the consecutive count after success", async () => {
    const server = await startServer({ silentCommands: ["slow"] });
    const acquisition = acquireLocalSocketCiv7Tuner({
      host: "127.0.0.1",
      port: server.port,
      env: {},
    });
    const program = Effect.gen(function* () {
      const tuner = yield* acquisition;
      const failure = yield* Effect.flip(tuner.execute({ command: "slow", timeoutMs: 25 }));
      const afterTimeout = tuner.inspect();
      const success = yield* tuner.execute({ command: "fast" });
      return { failure, afterTimeout, success, afterSuccess: tuner.inspect() };
    });
    const scoped = Effect.scoped(program);
    const result = await Effect.runPromise(scoped);

    expect(result.failure).toMatchObject({
      reason: "response-timeout",
      dispatchStatus: "indeterminate",
      connectionEpoch: 1,
    });
    expect(result.afterTimeout).toMatchObject({
      connected: true,
      consecutiveResponseTimeouts: 1,
      totalResponseTimeouts: 1,
    });
    expect(result.success.output).toEqual(["null"]);
    expect(result.afterSuccess).toMatchObject({
      connected: true,
      consecutiveResponseTimeouts: 0,
      totalResponseTimeouts: 1,
    });
  });
});

async function startServer(options: TestServerOptions = {}): Promise<TestServer> {
  let connections = 0;
  let commands = 0;
  let finReceived = false;
  const received: string[] = [];
  const held: Array<() => void> = [];
  const sockets = new Set<Socket>();
  const server = createServer({ allowHalfOpen: options.holdFinOpen === true }, (socket) => {
    connections += 1;
    const stateId = connections > 1 ? options.reconnectedStateId : undefined;
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("end", () => {
      finReceived = true;
      if (!options.holdFinOpen) socket.end();
    });
    socket.on("error", () => {});
    let buffer = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      if (!Buffer.isBuffer(chunk)) throw new Error("Expected binary Civ7 Tuner data.");
      buffer = Buffer.concat([buffer, chunk]);
      for (;;) {
        const request = parseRequest(buffer);
        if (!request) return;
        buffer = buffer.subarray(request.bytesRead);
        received.push(request.message);
        commands += Number(request.message !== "LSQ:");
        const response = encodeResponse(
          request.listenerId,
          responseParts(request.message, stateId)
        );
        const action = responseAction(request.message, commands, options);
        if (options.holdReplies?.includes(request.message)) {
          held.push(() => {
            if (socket.writable) applyResponseAction(action, socket, response);
          });
        } else {
          applyResponseAction(action, socket, response);
        }
      }
    });
  });

  await listen(server);
  const close = async () => {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
  openServers.push(close);

  return {
    port: (server.address() as { port: number }).port,
    connections: () => connections,
    releaseReplies: () => {
      for (const reply of held.splice(0)) reply();
    },
    activeConnections: () => sockets.size,
    finReceived: () => finReceived,
    finishPeers: () => {
      for (const socket of sockets) socket.end();
    },
    received: () => received,
    close,
  };
}

function shouldRemainSilent(message: string, options: TestServerOptions): boolean {
  return options.silentCommands?.some((command) => message.includes(`:${command}`)) ?? false;
}

function applyResponseAction(
  action: "silent" | "close" | "end" | "write",
  socket: Socket,
  response: Buffer
): void {
  const actions = {
    silent: () => undefined,
    close: () => socket.end(),
    end: () => socket.end(response),
    write: () => socket.write(response),
  } as const;
  actions[action]();
}

function responseAction(
  message: string,
  commandCount: number,
  options: TestServerOptions
): "silent" | "close" | "end" | "write" {
  const isFirstCommand = commandCount === 1 && message !== "LSQ:";
  const candidates = [
    [shouldRemainSilent(message, options), "silent"],
    [options.closeAfterFirstCommandWithoutResponse === true && isFirstCommand, "close"],
    [options.endAfterFirstCommand === true && isFirstCommand, "end"],
  ] as const;
  return candidates.find(([matches]) => matches)?.[1] ?? "write";
}

async function waitUntil(predicate: () => boolean): Promise<void> {
  const deadline = Date.now() + 1_000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("Timed out waiting for test condition.");
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

function responseParts(message: string, stateId = "65535"): readonly string[] {
  if (message === "LSQ:") return [stateId, "App UI", "1", "Tuner"];
  return ["null"];
}

function listen(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", resolve);
    server.once("error", reject);
  });
}

function parseRequest(
  buffer: Buffer
): Readonly<{ listenerId: number; message: string; bytesRead: number }> | undefined {
  if (buffer.length < 8) return undefined;
  const messageLength = buffer.readUInt32LE(0);
  const bytesRead = 8 + messageLength;
  if (buffer.length < bytesRead) return undefined;
  return {
    listenerId: buffer.readUInt32LE(4),
    message: buffer.subarray(8, bytesRead).toString("utf8").replace(/\0$/, ""),
    bytesRead,
  };
}

function encodeResponse(listenerId: number, parts: readonly string[]): Buffer {
  const message = Buffer.from(`${parts.join("\0")}\0`, "utf8");
  const frame = Buffer.alloc(8 + message.length);
  frame.writeUInt32LE(message.length, 0);
  frame.writeUInt32LE(listenerId, 4);
  message.copy(frame, 8);
  return frame;
}

/** Two native callers of one process binding. Keep the handles to challenge host shutdown. */
function managedHost(port: number) {
  const provider = localSocketCiv7TunerProvider({ host: "127.0.0.1", port, env: {} });
  const required = requireResource({ resource: civ7Tuner, reason: "Inspect the Tuner session" });
  const retained: Civ7Tuner[] = [];
  const plugin = defineCliTopicPlugin({
    capability: "tuner",
    services: {},
    resourceRequirements: [required],
    commands: ["first", "second"].map((id) =>
      defineCommand({
        id,
        source: { id },
        input: RuntimeSchema.fromTypeBox(cliSchema.object({})),
        effect: ({ resources }) =>
          Effect.sync(() => {
            const tuner = resources.get(required);
            retained.push(tuner);
            return tuner.inspect();
          }),
      })
    ),
  });
  const app = defineApp({ id: "tuner.proof", plugins: [plugin] });
  const profile = defineRuntimeProfile({
    id: "local",
    providers: [providerSelection({ resource: civ7Tuner, provider })],
    harnesses: ["cli.native"],
  });
  const process = defineProcessCatalog({ cli: { id: "cli", roles: ["cli"] } }).cli;
  const entrypoint = defineEntrypoint({
    id: "cli",
    app,
    profile,
    process,
    identity: {
      app: app.id,
      process: process.id,
      entrypoint: "cli",
      deployment: "local",
      source: "proof",
    },
  });

  return async function start() {
    let commands: readonly LoweredCliCommand[] = [];
    const host = await startApp(entrypoint, {
      sources: { appRoot: import.meta.dirname },
      integrations: [
        {
          surface: "cli/commands",
          harness: {
            id: "cli.native",
            roles: ["cli"],
            surfaces: ["cli/commands"],
            async mount(input) {
              commands = input.mountReadyPayloads.flatMap(({ payload }) => payload);
              return { stop: async () => {} };
            },
          },
        },
      ],
      finalization: { policy: "waitForNativeStop", deadlineMs: 2000 },
    });
    return {
      stop: () => host.stop(),
      async inspect() {
        for (const command of commands) await command.invoke({});
        return retained.splice(0);
      },
    };
  };
}
