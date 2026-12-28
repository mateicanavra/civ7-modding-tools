import type { Socket } from "node:net";

import {
  type Civ7CommandDispatchStatus,
  Civ7DirectControlError,
  directControlErrorWithDispatchStatus,
} from "../direct-control-error.js";
import { resolveCiv7DirectControlConfig } from "./config.js";
import { type Civ7TunerFrame, encodeCiv7TunerRequest, parseCiv7TunerFrame } from "./framing.js";
import { allocateListenerId } from "./listener-id.js";
import { openCiv7TunerSocket } from "./socket.js";
import { selectCiv7TunerState, tunerStatesFromParts } from "./state.js";
import type {
  Civ7CommandResult,
  Civ7DirectControlEndpoint,
  Civ7DirectControlOptions,
  Civ7DirectControlSessionStats,
  Civ7TunerState,
  Civ7TunerStateSelection,
} from "./types.js";

/** How long a graceful FIN gets before `close()` falls back to `destroy()`. */
const GRACEFUL_CLOSE_TIMEOUT_MS = 1_000;

type PendingCiv7TunerRequest = {
  resolve: (frame: Civ7TunerFrame) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
  message: string;
};

type Civ7DirectControlConfig = ReturnType<typeof resolveCiv7DirectControlConfig>;

export class Civ7DirectControlSession {
  private readonly config: Civ7DirectControlConfig;
  private socket: Socket | undefined;
  private endpointValue: Civ7DirectControlEndpoint | undefined;
  private buffer = Buffer.alloc(0);
  private readonly pending = new Map<number, PendingCiv7TunerRequest>();
  private consecutiveResponseTimeouts = 0;
  private totalResponseTimeouts = 0;
  private connecting: Promise<Civ7DirectControlEndpoint> | undefined;
  private connectionEpochValue = 0;

  constructor(options: Civ7DirectControlOptions = {}) {
    this.config = resolveCiv7DirectControlConfig(options);
  }

  get endpoint(): Civ7DirectControlEndpoint | undefined {
    return this.endpointValue;
  }

  /**
   * Monotonic identity of the physical tuner socket owned by this logical
   * session. Zero means no socket has been acquired yet; every successful
   * physical acquisition increments the epoch, including reconnects to the
   * same host and port.
   */
  get connectionEpoch(): number {
    return this.connectionEpochValue;
  }

  /**
   * Health counters observed on this socket — the one vantage point that
   * sees ALL traffic on a shared session (every consumer's requests). A
   * sustained run of response-timeouts is the wedged/busy-tuner signature
   * the studio's backoff gate keys on.
   */
  get stats(): Civ7DirectControlSessionStats {
    return {
      consecutiveResponseTimeouts: this.consecutiveResponseTimeouts,
      totalResponseTimeouts: this.totalResponseTimeouts,
    };
  }

  /**
   * Concurrency-safe: parallel callers (a shared session's first burst of
   * polls) await ONE in-flight attempt instead of each opening a socket —
   * without this, every concurrent `connect()` saw "no socket", dialed its
   * own, the last assignment won, and the rest leaked open.
   */
  async connect(): Promise<Civ7DirectControlEndpoint> {
    if (this.socket && isReusableSocket(this.socket) && this.endpointValue) {
      return this.endpointValue;
    }
    if (this.connecting) return await this.connecting;
    const attempt = this.establishConnection();
    this.connecting = attempt;
    try {
      return await attempt;
    } finally {
      if (this.connecting === attempt) this.connecting = undefined;
    }
  }

  private async establishConnection(): Promise<Civ7DirectControlEndpoint> {
    await this.retireConnection();
    const errors: Array<{ host: string; error: string }> = [];
    for (const host of this.config.hosts) {
      try {
        const socket = await openCiv7TunerSocket({
          host,
          port: this.config.port,
          timeoutMs: this.config.timeoutMs,
        });
        this.socket = socket;
        this.endpointValue = { host, port: this.config.port };
        this.connectionEpochValue += 1;
        this.buffer = Buffer.alloc(0);
        socket.on("data", (chunk) => this.handleData(socket, chunk));
        socket.once("error", (err) => {
          this.invalidateConnection(
            socket,
            new Civ7DirectControlError("connection-failed", err.message, { cause: err })
          );
        });
        socket.once("end", () => {
          this.invalidateConnection(
            socket,
            new Civ7DirectControlError("socket-closed", "Civ7 tuner socket ended")
          );
        });
        socket.once("close", () => {
          this.invalidateConnection(
            socket,
            new Civ7DirectControlError("socket-closed", "Civ7 tuner socket closed")
          );
        });
        return this.endpointValue;
      } catch (err) {
        errors.push({ host, error: errorMessage(err) });
      }
    }

    throw new Civ7DirectControlError(
      "all-hosts-unavailable",
      `Unable to reach Civ7 tuner socket on ${this.config.hosts.join(", ")}:${this.config.port}`,
      { details: errors }
    );
  }

  /**
   * Retires the current physical socket epoch while preserving this logical
   * session. The next command lazily acquires a fresh tuner connection.
   */
  async resetConnection(): Promise<void> {
    await this.retireConnection();
  }

  /**
   * Graceful close: FIN first (`socket.end()`), so the game can release its
   * descriptor cleanly — abrupt `destroy()` teardown is the suspected driver
   * of the game-side fd leak that wedges the tuner after long sessions. The
   * destroy fallback only fires if the peer never completes the handshake.
   */
  async close(): Promise<void> {
    await this.retireConnection();
  }

  private async retireConnection(): Promise<void> {
    const socket = this.socket;
    if (!socket) return;
    this.invalidateConnection(
      socket,
      new Civ7DirectControlError("socket-closed", "Civ7 tuner socket closed")
    );
    if (socket.destroyed || socket.readyState === "closed") return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => socket.destroy(), GRACEFUL_CLOSE_TIMEOUT_MS);
      socket.once("close", () => {
        clearTimeout(timer);
        resolve();
      });
      // Post-end errors (peer reset during the handshake) must not surface as
      // unhandled; "close" always follows.
      socket.on("error", () => {});
      socket.end();
    });
  }

  async queryStates(options: { timeoutMs?: number } = {}): Promise<ReadonlyArray<Civ7TunerState>> {
    const response = await this.request("LSQ:", options.timeoutMs);
    return tunerStatesFromParts(response.parts);
  }

  async executeCommand(options: {
    command: string;
    state?: Civ7TunerStateSelection;
    timeoutMs?: number;
  }): Promise<Civ7CommandResult> {
    let dispatchStatus: Civ7CommandDispatchStatus = "not-dispatched";
    try {
      const command = options.command.trim();
      if (!command) {
        throw new Civ7DirectControlError("command-failed", "Civ7 command must not be empty");
      }
      const states = await this.queryStates({ timeoutMs: options.timeoutMs });
      const stateConnectionEpoch = this.connectionEpoch;
      const state = selectCiv7TunerState(states, options.state);
      const response = await this.requestOnConnectionEpoch(
        `CMD:${state.id}:${command}`,
        stateConnectionEpoch,
        options.timeoutMs,
        () => {
          dispatchStatus = "indeterminate";
        }
      );
      dispatchStatus = "dispatched";
      const endpoint = this.endpoint;
      if (!endpoint) {
        throw new Civ7DirectControlError(
          "socket-closed",
          "Civ7 tuner socket closed after command completed"
        );
      }
      return {
        host: endpoint.host,
        port: endpoint.port,
        state,
        output: response.parts,
      };
    } catch (cause) {
      throw directControlErrorWithDispatchStatus(cause, dispatchStatus);
    }
  }

  async request(message: string, timeoutMs = this.config.timeoutMs): Promise<Civ7TunerFrame> {
    await this.connect();
    const socket = this.socket;
    if (!socket || !isReusableSocket(socket)) {
      throw new Civ7DirectControlError(
        "socket-closed",
        `Civ7 tuner socket is closed before ${message}`
      );
    }
    return await this.sendRequest(socket, message, timeoutMs);
  }

  private requestOnConnectionEpoch(
    message: string,
    expectedConnectionEpoch: number,
    timeoutMs = this.config.timeoutMs,
    onWrite?: () => void
  ): Promise<Civ7TunerFrame> {
    const socket = this.socket;
    if (
      this.connectionEpochValue !== expectedConnectionEpoch ||
      !socket ||
      !isReusableSocket(socket)
    ) {
      throw new Civ7DirectControlError(
        "socket-closed",
        "Civ7 tuner connection changed after state selection; command was not sent",
        {
          details: {
            expectedConnectionEpoch,
            observedConnectionEpoch: this.connectionEpochValue,
          },
        }
      );
    }
    return this.sendRequest(socket, message, timeoutMs, onWrite);
  }

  private async sendRequest(
    socket: Socket,
    message: string,
    timeoutMs: number,
    onWrite?: () => void
  ): Promise<Civ7TunerFrame> {
    const listenerId = allocateListenerId();
    const response = new Promise<Civ7TunerFrame>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(listenerId);
        this.consecutiveResponseTimeouts += 1;
        this.totalResponseTimeouts += 1;
        reject(
          new Civ7DirectControlError(
            "response-timeout",
            `Timed out waiting for Civ7 tuner response to ${message}`
          )
        );
      }, timeoutMs);
      this.pending.set(listenerId, { resolve, reject, timer, message });
    });
    try {
      socket.write(encodeCiv7TunerRequest(listenerId, message));
      onWrite?.();
    } catch (cause) {
      const pending = this.pending.get(listenerId);
      if (pending) {
        clearTimeout(pending.timer);
        this.pending.delete(listenerId);
      }
      throw cause;
    }
    return await response;
  }

  private handleData(socket: Socket, chunk: Buffer | string): void {
    if (this.socket !== socket) return;
    // The length and listener ID are binary. Decoding as text can lose header bytes.
    if (typeof chunk === "string") {
      socket.destroy(new Error("Expected binary Civ7 Tuner data."));
      return;
    }
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      const parsed = parseCiv7TunerFrame(this.buffer);
      if (!parsed) return;
      this.buffer = this.buffer.subarray(parsed.bytesRead);
      const pending = this.pending.get(parsed.frame.listenerId);
      if (!pending) continue;
      clearTimeout(pending.timer);
      this.pending.delete(parsed.frame.listenerId);
      this.consecutiveResponseTimeouts = 0;
      pending.resolve(parsed.frame);
    }
  }

  private invalidateConnection(socket: Socket, err: Civ7DirectControlError): void {
    if (this.socket !== socket) return;
    this.socket = undefined;
    this.endpointValue = undefined;
    this.buffer = Buffer.alloc(0);
    this.rejectPending(err);
  }

  private rejectPending(err: Civ7DirectControlError): void {
    for (const [listenerId, pending] of this.pending) {
      clearTimeout(pending.timer);
      this.pending.delete(listenerId);
      pending.reject(
        new Civ7DirectControlError(
          err.code,
          err.message === "Civ7 tuner socket closed"
            ? `Civ7 tuner socket closed while waiting for ${pending.message}`
            : err.message,
          { cause: err, details: { message: pending.message } }
        )
      );
    }
  }
}

function isReusableSocket(socket: Socket): boolean {
  return (
    socket.readyState === "open" &&
    !socket.destroyed &&
    !socket.readableEnded &&
    !socket.writableEnded
  );
}

export async function withCiv7DirectControlSession<T>(
  options: Civ7DirectControlOptions,
  run: (session: Civ7DirectControlSession) => Promise<T>
): Promise<T> {
  // Caller-owned shared session: reuse, never close — the owner (e.g. the
  // studio daemon's Effect-scoped service) manages acquisition/release.
  if (options.session) {
    return await run(options.session);
  }
  const session = new Civ7DirectControlSession(options);
  try {
    return await run(session);
  } finally {
    await session.close();
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
