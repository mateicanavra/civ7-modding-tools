import assert from "node:assert/strict";
import type { Civ7LocalClient } from "@civ7/local-api/client";
import { startDaemon } from "../../server.js";
import { type DaemonConfig, daemonConfig } from "../../src/runtime/config.js";

type Attribute = { key: string; value: { stringValue: string } };
export type Span = {
  kind: number;
  name: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  startTimeUnixNano: string;
  attributes: Attribute[];
};
export type Batch = {
  resourceSpans: {
    resource: { attributes: Attribute[] };
    scopeSpans: { spans: Span[] }[];
  }[];
};

export function receiveTraces(batches: Batch[], status = () => 200) {
  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      if (request.method !== "POST" || new URL(request.url).pathname !== "/v1/traces")
        return new Response(null, { status: 404 });
      batches.push(JSON.parse(await request.text()));
      return Response.json({}, { status: status() });
    },
  });
}

export function spanOwner(byId: ReadonlyMap<string, Span>) {
  // Native oRPC spans can intervene. Follow IDs, not adjacency or matching method names.
  return function owner(span: Span, name: string) {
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
  };
}

/** Exercise the real process lease without requiring a developer's collector. */
export async function verifyLocalTrace(
  config: DaemonConfig,
  connect: (origin: string) => Civ7LocalClient,
  requestId: string
) {
  const batches: Batch[] = [];
  let receiverStatus = 200;
  const receiver = receiveTraces(batches, () => receiverStatus);
  try {
    const settings = (port?: string, tunerPort = config.tunerPort) =>
      daemonConfig(config.repoRoot, {
        CIV7_LOCAL_API_TOKEN: config.token,
        CIV7_TUNER_PORT: String(tunerPort),
        CIV7_OTLP_TRACE_PORT: port,
      });
    for (const invalid of [undefined, "0", "65536", "5174", String(config.tunerPort), "1@host"])
      assert.equal(settings(invalid).tracePort, undefined);
    for (const reserved of ["4318", "04318", "4319"])
      assert.equal(settings(reserved, 4319).tracePort, undefined);
    assert.equal(settings("4320", 4319).tracePort, 4320);

    const { tracePort } = settings(String(receiver.port));
    assert.equal(tracePort, receiver.port);
    // Flush to the same receiver under both outcomes, then start a disabled lease.
    const instances = new Set<string>();
    for (const status of [200, 400]) {
      receiverStatus = status;
      const start = batches.length;
      const daemon = await startDaemon({ ...config, tracePort });
      const client = connect(daemon.origin);
      const copy = { configId: "absent-trace-map", digest: "a".repeat(64) };
      const state = await client.operations
        .current({})
        .then(async (current) => {
          const check = await client.saveDeploy.checkInstallation(copy);
          assert.equal(check.result, "source-changed");
          assert.equal(check.serverInstanceId, current.serverInstanceId);
          return current;
        })
        .finally(() => stopWithDeadline(daemon.stop));
      instances.add(state.serverInstanceId);
      const received = batches.slice(start);
      assert(state.saveDeploy.recent.some((save) => save.requestId === requestId));
      const groups = received.flatMap((batch) => batch.resourceSpans);
      for (const group of groups) {
        assert.deepEqual(
          Object.fromEntries(
            group.resource.attributes.map(({ key, value }) => [key, value.stringValue])
          ),
          {
            "service.name": "civ7-daemon",
            "service.instance.id": state.serverInstanceId,
            "habitat.process.role": "server",
          }
        );
      }
      const spans = groups.flatMap((group) => group.scopeSpans.flatMap((scope) => scope.spans));
      // Habitat also exports generic handler and procedure spans. Check the real
      // server/service boundaries separately and limit attributes across the trace.
      const operations = spans.filter(
        ({ name }) => name === "server.operation" || name === "service.operation"
      );
      assert.equal(operations.length, 4);
      for (const span of spans) {
        assert(!["controller.exchange", "tuner.begin", "tuner.take"].includes(span.name));
        for (const { key, value } of span.attributes) {
          assert.equal(key, "rpc.method");
          assert(
            ["operations.current", "saveDeploy.checkInstallation"].includes(value.stringValue)
          );
        }
      }
      for (const method of ["operations.current", "saveDeploy.checkInstallation"]) {
        const matching = operations.filter((span) =>
          span.attributes.some(
            ({ key, value }) => key === "rpc.method" && value.stringValue === method
          )
        );
        const server = matching.find((span) => span.name === "server.operation");
        const service = matching.find((span) => span.name === "service.operation");
        assert(server && service && server.traceId && server.traceId === service.traceId);
        for (const span of [server, service])
          assert.deepEqual(span.attributes, [
            { key: "rpc.method", value: { stringValue: method } },
          ]);
      }
      const exported = JSON.stringify(received);
      for (const secret of [config.token, config.repoRoot, requestId, copy.configId, copy.digest])
        assert(!exported.includes(secret));
    }
    assert.equal(instances.size, 2);

    const count = batches.length;
    const next = await startDaemon(config);
    const after = await connect(next.origin).operations.current({}).finally(next.stop);
    assert(!instances.has(after.serverInstanceId));
    assert(after.saveDeploy.recent.some((save) => save.requestId === requestId));
    assert.equal(batches.length, count);
  } finally {
    await receiver.stop(true);
  }
}

export async function stopWithDeadline(stop: () => Promise<void>) {
  const deadline = Promise.withResolvers<never>();
  const timer = setTimeout(
    () => deadline.reject(new Error("Daemon did not stop while flushing traces")),
    10000
  );
  try {
    await Promise.race([stop(), deadline.promise]);
  } finally {
    clearTimeout(timer);
  }
}
