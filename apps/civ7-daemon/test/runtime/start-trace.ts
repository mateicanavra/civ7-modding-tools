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
  ])
    assert(!exported.includes(secret), "Private Start data reached the trace receiver");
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
  for (const exchange of exchanges)
    assert(starts.some((start) => owner(exchange, "service.operation") === start));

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
      const children = commands
        .filter((command) => owner(command, "controller.exchange") === call)
        .sort(started);
      const terminal = i === 0 && call === calls.at(-1) ? "indeterminate" : "ready";
      assert(children.length >= 2 && children.length <= 8);
      assert.equal(children[0].name, "tuner.begin");
      assert.equal(attr(children[0], "tuner.outcome"), "ticket");
      for (const take of children.slice(1)) {
        assert.equal(take.name, "tuner.take");
        assert.equal(attr(take, "tuner.outcome"), take === children.at(-1) ? terminal : "pending");
      }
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
