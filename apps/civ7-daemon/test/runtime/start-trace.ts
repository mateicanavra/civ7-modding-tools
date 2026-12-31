import assert from "node:assert/strict";
import { type Batch, type Span, spanOwner } from "./telemetry.js";

function attr(span: Span, key: string) {
  return span.attributes.find((entry) => entry.key === key)?.value.stringValue;
}

function started(a: Span, b: Span) {
  return Number(BigInt(a.startTimeUnixNano) - BigInt(b.startTimeUnixNano));
}

// A and B are serialized by the Desktop trial. OTLP batches can arrive out of order.
// The admission spans can end while the writer still owns its shell session.
export function checkStartTraces(batches: Batch[], secrets: string[]) {
  const exported = JSON.stringify(batches);
  for (const secret of [
    ...secrets,
    "Civ7ControllerV1",
    "MAPSIZE_STANDARD",
    "studio-run.js",
    "expectedBoot",
    "mapSeed",
    "gameSeed",
    "expectedPlayerId",
    "observedTarget",
  ])
    assert(!exported.includes(secret), "Private Studio data reached the trace receiver");
  const resources = batches.flatMap((batch) => batch.resourceSpans);
  const instances = new Set<string>();
  for (const { resource } of resources) {
    const fields = Object.fromEntries(
      resource.attributes.map(({ key, value }) => [key, value.stringValue])
    );
    assert.deepEqual(Object.keys(fields).sort(), [
      "habitat.process.role",
      "service.instance.id",
      "service.name",
    ]);
    assert.equal(fields["service.name"], "civ7-daemon");
    assert.equal(fields["habitat.process.role"], "server");
    instances.add(fields["service.instance.id"]);
  }
  assert.equal(instances.size, 1);
  const spans = resources.flatMap((group) => group.scopeSpans.flatMap((scope) => scope.spans));
  const byId = new Map(spans.map((span) => [span.spanId, span]));
  assert.equal(byId.size, spans.length);
  const owner = spanOwner(byId);
  const starts = spans
    .filter(
      (span) => span.name === "service.operation" && attr(span, "rpc.method") === "runInGame.start"
    )
    .sort(started);
  assert.equal(starts.length, 2);
  assert.notEqual(starts[0].traceId, starts[1].traceId);
  const exchanges = spans.filter((span) => span.name === "controller.exchange");
  const commands = spans.filter(
    (span) => span.name === "tuner.begin" || span.name === "tuner.take"
  );
  for (const span of spans) {
    assert(span.spanId && span.traceId);
    if (span.parentSpanId) assert.equal(byId.get(span.parentSpanId)?.traceId, span.traceId);
    for (const { key, value } of span.attributes) {
      if (key === "rpc.method")
        assert(
          [
            "control.reportedSeeds",
            "map.summary",
            "operations.current",
            "runInGame.start",
            "runInGame.status",
            "saveDeploy.checkInstallation",
          ].includes(value.stringValue)
        );
      else if (key === "error.type") assert.equal(value.stringValue, "_OTHER");
      else if (key === "tuner.outcome") assert(commands.includes(span));
      else {
        assert(exchanges.includes(span));
        assert(key === "controller.method" || key === "controller.outcome");
      }
    }
  }
  assert(
    spans.some(
      (span) => span.name === "service.operation" && attr(span, "rpc.method") === "runInGame.status"
    )
  );
  for (const command of commands) assert(owner(command, "controller.exchange"));
  function checkCommands(call: Span, terminal: "ready" | "indeterminate") {
    const children = commands
      .filter((command) => owner(command, "controller.exchange") === call)
      .sort(started);
    assert(children.length >= 2 && children.length <= 8);
    assert.equal(children[0].name, "tuner.begin");
    assert.equal(attr(children[0], "tuner.outcome"), "ticket");
    for (const take of children.slice(1)) {
      assert.equal(take.name, "tuner.take");
      assert.equal(attr(take, "tuner.outcome"), take === children.at(-1) ? terminal : "pending");
    }
  }

  // The server owns the target checks. Play owns the single summary between them.
  const reads = spans
    .filter(
      (span) =>
        span.name === "server.operation" && attr(span, "rpc.method") === "control.reportedSeeds"
    )
    .sort(started);
  assert.equal(reads.length, 3);
  assert.equal(new Set([...starts, ...reads].map((span) => span.traceId)).size, 5);
  for (const exchange of exchanges) {
    const service = owner(exchange, "service.operation");
    if (service && starts.includes(service)) continue;
    const server = owner(exchange, "server.operation");
    assert(server && reads.includes(server));
  }
  for (const [i, read] of reads.entries()) {
    const services = spans.filter(
      (span) => span.name === "service.operation" && owner(span, "server.operation") === read
    );
    assert.deepEqual(
      services.map((span) => attr(span, "rpc.method")),
      ["map.summary"]
    );
    const calls = exchanges
      .filter((span) => owner(span, "server.operation") === read)
      .sort(started);
    const outcome = i === 2 ? "unavailable" : "observed";
    const ping = ["instance.ping", "observed"];
    const summary = ["game.mapSummary", outcome];
    assert.deepEqual(
      calls.map((call) => [attr(call, "controller.method"), attr(call, "controller.outcome")]),
      i === 2 ? [ping, summary] : [ping, summary, ping]
    );
    for (const call of calls) {
      assert.equal(owner(call, "service.operation"), call === calls[1] ? services[0] : undefined);
      checkCommands(call, "ready");
    }
    console.error("Desktop seed trace", i + 1, calls.length, "exchanges, summary", outcome);
  }

  for (const [i, start] of starts.entries()) {
    const server = owner(start, "server.operation");
    assert(server && attr(server, "rpc.method") === "runInGame.start");
    const trace = spans.filter((span) => span.traceId === start.traceId);
    assert.equal(trace.filter((span) => !span.parentSpanId).length, 1);
    assert.equal(trace.filter((span) => span.name === "service.operation").length, 1);
    const calls = exchanges
      .filter((span) => owner(span, "service.operation") === start)
      .sort(started);
    const host = i === 0 ? "indeterminate" : "returned-true";
    assert.deepEqual(
      calls.map((call) => [attr(call, "controller.method"), attr(call, "controller.outcome")]),
      [
        ["instance.ping", "observed"],
        ["shell.setupInspect", "observed"],
        ["shell.setupApply", "applied"],
        ["shell.setupInspect", "observed"],
        ["shell.setupApply", "applied"],
        ["shell.setupInspect", "observed"],
        ["shell.hostStart", host],
      ]
    );
    for (const call of calls) {
      checkCommands(call, i === 0 && call === calls.at(-1) ? "indeterminate" : "ready");
    }
    console.error(
      "Desktop Start trace",
      i === 0 ? "A" : "B",
      calls.length,
      "exchanges, host",
      host
    );
  }
}
