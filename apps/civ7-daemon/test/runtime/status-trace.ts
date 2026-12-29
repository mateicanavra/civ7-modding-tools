import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { join } from "node:path";
import { createLocalClient } from "@civ7/local-api/client";
import { startDaemon } from "../../server.js";
import { controllerPeer } from "./controller-peer.js";
import { type Batch, type Span, stopWithDeadline } from "./telemetry.js";

type Scenario = "observed" | "bad-ping" | "bad-final" | "offline" | "disabled";

function attr(span: Span, key: string) {
  return span.attributes.find((entry) => entry.key === key)?.value.stringValue;
}

function checkTrace(batches: Batch[], scenario: Scenario, methods: string[]) {
  const resources = batches.flatMap((batch) => batch.resourceSpans);
  const instances = new Set<string>();
  for (const resource of resources) {
    const identity = Object.fromEntries(
      resource.resource.attributes.map(({ key, value }) => [key, value.stringValue])
    );
    assert.deepEqual(Object.keys(identity).sort(), [
      "habitat.process.role",
      "service.instance.id",
      "service.name",
    ]);
    assert.equal(identity["service.name"], "civ7-daemon");
    assert.equal(identity["habitat.process.role"], "server");
    instances.add(identity["service.instance.id"]);
  }
  assert.equal(instances.size, 1);
  const spans = resources.flatMap((resource) =>
    resource.scopeSpans.flatMap((scope) => scope.spans)
  );
  const byId = new Map(spans.map((span) => [span.spanId, span]));
  assert.equal(byId.size, spans.length);
  assert.equal(new Set(spans.map((span) => span.traceId)).size, 1);
  assert.equal(spans.filter((span) => !span.parentSpanId).length, 1);
  for (const span of spans) {
    assert(span.traceId && span.spanId);
    if (span.parentSpanId) assert(byId.has(span.parentSpanId));
    for (const { key, value } of span.attributes) {
      if (key === "rpc.method") assert.equal(value.stringValue, "autoplay.status");
      else if (key === "tuner.outcome") assert(["tuner.begin", "tuner.take"].includes(span.name));
      else {
        assert.equal(span.name, "controller.exchange");
        assert(["controller.method", "controller.outcome"].includes(key));
      }
    }
  }
  const named = (name: string) => spans.filter((span) => span.name === name);
  const servers = named("server.operation");
  assert.equal(servers.length, 1);
  const services = named("service.operation");
  assert.equal(services.length, scenario === "bad-ping" ? 1 : 2);
  for (const span of [...servers, ...services])
    assert.equal(attr(span, "rpc.method"), "autoplay.status");

  // Native oRPC spans can intervene. Follow IDs, not adjacency or matching method names.
  function owner(span: Span, name: string) {
    let id = span.parentSpanId;
    const seen = new Set<string>();
    while (id) {
      assert(!seen.has(id));
      seen.add(id);
      const parent = byId.get(id);
      assert(parent);
      if (parent.name === name) return parent;
      id = parent.parentSpanId;
    }
    return undefined;
  }
  const operations = services.find((span) => !owner(span, "service.operation"));
  assert(operations && owner(operations, "server.operation") === servers[0]);
  const play = services.find((span) => owner(span, "service.operation") === operations);
  if (scenario !== "bad-ping") assert(play);

  const exchanges = named("controller.exchange");
  assert.equal(exchanges.length, methods.length);
  const commands = [...named("tuner.begin"), ...named("tuner.take")];
  for (const command of commands) assert(owner(command, "controller.exchange"));
  for (const [i, method] of methods.entries()) {
    const matches: Span[] = exchanges.filter(
      (span) =>
        attr(span, "controller.method") === method &&
        owner(span, "service.operation") === (i === 2 ? play : operations)
    );
    assert.equal(matches.length, 1);
    const exchange = matches[0];
    const corrupt = scenario === "bad-ping" || (scenario === "bad-final" && i === 2);
    assert.equal(attr(exchange, "controller.outcome"), corrupt ? "indeterminate" : "observed");
    const children = commands
      .filter((span) => owner(span, "controller.exchange") === exchange)
      .sort((a, b) => Number(BigInt(a.startTimeUnixNano) - BigInt(b.startTimeUnixNano)));
    assert(children.length >= 2 && children.length <= 8);
    assert.equal(children[0].name, "tuner.begin");
    assert.equal(attr(children[0], "tuner.outcome"), "ticket");
    for (const take of children.slice(1)) {
      assert.equal(take.name, "tuner.take");
      assert.equal(attr(take, "tuner.outcome"), take === children.at(-1) ? "ready" : "pending");
    }
  }
}

/** Exercise the mounted read once per lease. The peer owns only synthetic game state. */
export async function verifyStatusTrace(root: string) {
  const peer = await controllerPeer();
  const batches: Batch[] = [];
  const receiver = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      if (request.method !== "POST" || new URL(request.url).pathname !== "/v1/traces")
        return new Response(null, { status: 404 });
      batches.push(JSON.parse(await request.text()));
      return Response.json({});
    },
  });
  // Hold the port and drop connections without an HTTP response. No free-port race.
  let drops = 0;
  const offline = createServer((socket) => {
    drops++;
    socket.destroy();
  });
  try {
    offline.listen(0, "127.0.0.1");
    await once(offline, "listening");
    const address = offline.address();
    assert(address && typeof address !== "string");
    for (const scenario of ["observed", "bad-ping", "bad-final", "offline", "disabled"] as const) {
      const offset = peer.operations.length;
      const start = batches.length;
      const priorDrops = drops;
      const token = randomUUID();
      const requestId = randomUUID();
      if (scenario === "bad-ping") peer.malformNextPingReply();
      if (scenario === "bad-final") peer.malformSecondObservationReply();
      const daemon = await startDaemon({
        repoRoot: root,
        coordinationRoot: join(root, "status-state"),
        port: 0,
        token,
        tunerPort: peer.port,
        tracePort:
          scenario === "disabled"
            ? undefined
            : scenario === "offline"
              ? address.port
              : receiver.port,
      });
      const client = createLocalClient({
        url: daemon.origin + "/rpc",
        headers: { authorization: "Bearer " + token },
      });
      const reply = await client.autoplay
        .status({ requestId })
        .finally(() => stopWithDeadline(daemon.stop));
      await peer.assertReleased();
      const methods = ["instance.ping"];
      if (scenario !== "bad-ping") methods.push("game.autoplayObserve", "game.autoplayObserve");
      assert.deepEqual(peer.operations.slice(offset), methods);
      assert.equal(peer.calls.length, 0);
      assert.equal(reply.requestId, requestId);
      assert.equal(reply.dispatch, "not-dispatched");
      assert.equal(reply.configuration, "unchanged");
      if (scenario === "bad-ping" || scenario === "bad-final") {
        assert.equal(reply.status, scenario === "bad-ping" ? "refused" : "failed");
        assert.equal(reply.reason, "unavailable");
        assert.equal(reply.before, undefined);
      } else {
        assert.equal(reply.status, "confirmed");
        assert.equal(reply.reason, "inactive");
        assert.equal(reply.before?.isActive, false);
      }
      const received = batches.slice(start);
      assert.equal(drops > priorDrops, scenario === "offline");
      if (scenario === "disabled" || scenario === "offline") assert.equal(received.length, 0);
      else checkTrace(received, scenario, methods);
      const exported = JSON.stringify(received);
      for (const secret of [token, requestId, root]) assert(!exported.includes(secret));
    }
  } finally {
    offline.close();
    await receiver.stop(true);
    peer.close();
  }
}
