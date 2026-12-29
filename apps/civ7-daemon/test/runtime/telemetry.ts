import assert from "node:assert/strict";
import type { Civ7LocalClient } from "@civ7/local-api/client";
import { startDaemon } from "../../server.js";
import { type DaemonConfig, daemonConfig } from "../../src/runtime/config.js";

type Attribute = { key: string; value: { stringValue: string } };
type Span = { name: string; traceId: string; attributes: Attribute[] };
type Batch = {
  resourceSpans: {
    resource: { attributes: Attribute[] };
    scopeSpans: { spans: Span[] }[];
  }[];
};

/** Exercise the real process lease without requiring a developer's collector. */
export async function verifyLocalTrace(
  config: DaemonConfig,
  connect: (origin: string) => Civ7LocalClient,
  requestId: string
) {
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
  try {
    const settings = (port?: string) =>
      daemonConfig(config.repoRoot, {
        CIV7_LOCAL_API_TOKEN: config.token,
        CIV7_TUNER_PORT: String(config.tunerPort),
        CIV7_OTLP_TRACE_PORT: port,
      });
    for (const invalid of [undefined, "0", "65536", "5174", String(config.tunerPort), "1@host"])
      assert.equal(settings(invalid).tracePort, undefined);

    const { tracePort } = settings(String(receiver.port));
    assert.equal(tracePort, receiver.port);
    const daemon = await startDaemon({ ...config, tracePort });
    const state = await connect(daemon.origin).operations.current({}).finally(daemon.stop);
    assert(state.saveDeploy.recent.some((save) => save.requestId === requestId));
    const groups = batches.flatMap((batch) => batch.resourceSpans);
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
    const server = spans.find((span) => span.name === "server.operation");
    const service = spans.find((span) => span.name === "service.operation");
    assert(server && service && server.traceId && server.traceId === service.traceId);
    for (const span of [server, service])
      assert.deepEqual(span.attributes, [
        { key: "rpc.method", value: { stringValue: "operations.current" } },
      ]);
    const exported = JSON.stringify(batches);
    for (const secret of [config.token, config.repoRoot, requestId])
      assert(!exported.includes(secret));

    const count = batches.length;
    const next = await startDaemon(config);
    const after = await connect(next.origin).operations.current({}).finally(next.stop);
    assert.notEqual(after.serverInstanceId, state.serverInstanceId);
    assert.equal(batches.length, count);
  } finally {
    await receiver.stop(true);
  }
}
