import assert from "node:assert/strict";
import { createSharedController } from "@civ7/controller-link";
import { acquireLocalSocketCiv7Tuner } from "@civ7/tuner/providers/local-socket";
import { Effect, Tracer } from "effect";
import { createStudioStart } from "../../src/runtime/adapters/studio-start.js";
import { installed, request } from "../adapters/studio-fixture.js";
import { appUiPeer } from "./controller-peer.js";
import { shellPeer } from "./shell-peer.js";

// Change only the collection response after the simulated host has returned.
// A document replacement exercises the real missing-slot path instead.
export async function qualifyHostTake() {
  for (const [fault, expected] of [
    ["valid", "ready"],
    ["replace", "missing"],
    ["empty", "empty"],
    ["multiple", "multiple"],
    ["non-json", "non-json"],
    ["invalid", "envelope"],
    ["uncorrelated", "invalid-ticket"],
    ["bad-reply", "ready"],
  ] as const) {
    const shell = await shellPeer();
    await shell.replaceDocument("small");
    let takes = 0;
    const peer = await appUiPeer(async (command) => {
      const raw = await shell.command(command);
      assert(raw);
      const value = JSON.parse(raw);
      if (value.operation === "shell.hostStart" && fault === "replace")
        await shell.replaceDocument();
      if (value.ticket?.operation !== "shell.hostStart") return raw;
      assert.equal(value.status, "ready");
      assert.deepEqual(value.reply.result, { kind: "returned", accepted: true });
      takes++;
      switch (fault) {
        case "empty":
          return "";
        case "multiple":
          return raw + "\0extra";
        case "non-json":
          return "synthetic non-JSON response";
        case "invalid":
          return "{}";
        case "uncorrelated":
          return JSON.stringify({ ...value, ticket: { ...value.ticket, boot: "other" } });
        case "bad-reply":
          return JSON.stringify({ ...value, reply: {} });
        default:
          return raw;
      }
    });
    try {
      const spans: Tracer.Span[] = [];
      const tracer = Tracer.make({
        span(options) {
          const span = Tracer.nativeTracer.span(options);
          spans.push(span);
          return span;
        },
      });
      const check = Effect.gen(function* () {
        const connection = yield* acquireLocalSocketCiv7Tuner({
          host: "127.0.0.1",
          port: peer.port,
          env: {},
        });
        const controller = createSharedController(connection);
        const attempt = createStudioStart(() => controller).forAttempt();
        const session = yield* Effect.promise(() => attempt.prepare(request));
        const apply = session.apply;
        assert(apply);
        assert.deepEqual(yield* Effect.promise(() => apply(installed)), {
          setupWrites: "observed",
          ready: true,
        });
        const result = yield* Effect.promise(() => session.hostStart(installed));
        assert.equal(result, fault === "valid" ? "returned-true" : "unknown");
        assert.equal(yield* Effect.promise(() => session.hostStart(installed)), "withheld");
        assert.deepEqual(shell.counts(), { setupCalls: 11, hostCalls: 1 });
        assert.equal(takes, fault === "replace" ? 0 : 1);
      });
      await Effect.runPromise(
        check.pipe(Effect.scoped, Effect.withSpan("admission"), Effect.withTracer(tracer))
      );
      await peer.assertReleased();
      assert.equal(peer.connections(), 1);
      const commands = spans
        .filter((s) => s.name === "tuner.begin" || s.name === "tuner.take")
        .map((s) => Object.fromEntries(s.attributes));
      const exchanges = spans.filter((s) => s.name === "controller.exchange");
      assert.equal(exchanges.length, 7);
      const ticket = { "tuner.outcome": "ticket" };
      const ready = { "tuner.outcome": "ready" };
      assert.deepEqual(commands.slice(0, 12), Array(6).fill([ticket, ready]).flat());
      assert.equal(exchanges.at(-1)?.attributes.get("controller.method"), "shell.hostStart");
      assert.equal(
        exchanges.at(-1)?.attributes.get("controller.outcome"),
        fault === "valid" ? "returned-true" : "indeterminate"
      );
      assert.deepEqual(commands.slice(12), [
        ticket,
        expected === "ready" || expected === "missing"
          ? { "tuner.outcome": expected }
          : { "tuner.outcome": "invalid", "tuner.rejection": expected },
      ]);
    } finally {
      peer.close();
    }
  }
}
