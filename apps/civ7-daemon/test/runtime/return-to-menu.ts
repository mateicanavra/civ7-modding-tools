import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createLocalClient } from "@civ7/local-api/client";
import { startDaemon } from "./built-daemon.js";
import { invokeCli } from "./cli.js";
import { controllerPeer } from "./controller-peer.js";
import { saveWorkspace } from "./shared.js";
import { type Batch, receiveTraces, spanOwner, stopWithDeadline } from "./telemetry.js";

export async function qualifyReturnToMenu() {
  for (const loseReply of [false, true]) await qualifyDispatch(loseReply);
}

async function qualifyDispatch(loseReply: boolean) {
  const peer = await controllerPeer();
  const workspace = await saveWorkspace(undefined, peer);
  const { modsDirectory: _mods, ...config } = workspace.config;
  const batches: Batch[] = [];
  const receiver = receiveTraces(batches);
  try {
    const first = await startDaemon({ ...config, tracePort: receiver.port });
    const original = await (async () => {
      const client = workspace.connect(first.origin);
      const guest = createLocalClient({ url: first.origin + "/rpc" });
      const api = client.returnToMenu;
      await assert.rejects(guest.returnToMenu.prepare({ requestId: randomUUID() }), {
        code: "UNAUTHORIZED",
      });
      peer.restart.saved = true;
      peer.restart.multiplayer = true;
      assert.equal(await api.prepare({ requestId: randomUUID() }), null);
      peer.restart.multiplayer = false;

      const transition = await api.prepare({ requestId: randomUUID() });
      assert(transition);
      peer.menu.transition();
      assert.equal((await api.send(transition)).dispatch, "not-dispatched");
      await peer.replaceDocument();
      const stale = await api.prepare({ requestId: randomUUID() });
      assert(stale);
      peer.advanceTurn();
      const edited = { ...stale, expectedTarget: { ...stale.expectedTarget, turn: 42 } };
      assert.equal((await api.send(edited)).reason, "preparation-required");
      assert.equal((await api.send(stale)).reason, "target-changed");

      const prepared = await invokeCli(config, first.origin, ["return-to-menu"], 0);
      assert.equal(prepared.ok, true);
      assert.equal(prepared.result.status, "prepared");
      const request: typeof stale = prepared.result.request;
      assert.equal(request.action, "returnToMenu");
      assert.equal(
        request.expectedTarget.serverInstanceId,
        (await client.operations.current({})).serverInstanceId
      );
      assert.equal(request.expectedTarget.playerId, 0);
      assert.equal(request.expectedTarget.turn, 42);
      await assert.rejects(guest.returnToMenu.send(request), { code: "UNAUTHORIZED" });
      await assert.rejects(guest.returnToMenu.receipt(request), { code: "UNAUTHORIZED" });
      await assert.rejects(client.restart.send(request), { code: "BAD_REQUEST" });
      assert.equal(await api.receipt(request), null);
      assert.equal(peer.menu.calls, 0);
      peer.menu.loseReply = loseReply;
      const sent = await invokeCli(
        config,
        first.origin,
        ["return-to-menu", "--send", JSON.stringify(request), "--discard-unsaved-progress"],
        loseReply ? 1 : 0
      );
      const outcome = loseReply
        ? { dispatch: "indeterminate", reason: "dispatch-unverified" }
        : { dispatch: "sent", reason: "return-to-menu-dispatched" };
      assert.deepEqual(sent, { ok: !loseReply, result: { request, ...outcome } });
      assert.equal(peer.menu.calls, 1);
      assert.equal(peer.operations.filter((op) => op === "game.returnToMenuSend").length, 1);
      assert.equal(peer.restart.calls, 0);
      assert.equal(peer.begin.calls, 0);
      return { request, sent, outcome };
    })().finally(() => stopWithDeadline(first.stop));
    checkMenuTrace(batches, [config.token, config.repoRoot, original.request.requestId]);
    await peer.assertReleased();

    const before = peer.connections();
    const next = await startDaemon(config);
    try {
      const { request, sent, outcome } = original;
      const api = workspace.connect(next.origin).returnToMenu;
      const receipt = await invokeCli(
        config,
        next.origin,
        ["return-to-menu", "--receipt", JSON.stringify(request)],
        loseReply ? 1 : 0
      );
      assert.deepEqual(receipt, sent);
      const changed = { ...request, expectedTarget: { ...request.expectedTarget, turn: 43 } };
      assert.equal(await api.receipt(changed), null);
      assert.equal((await api.send(changed)).reason, "request-conflict");
      assert.deepEqual(await api.send(request), { requestId: request.requestId, ...outcome });
      assert.equal(
        (await api.send({ ...request, requestId: randomUUID() })).reason,
        "target-changed"
      );
      assert.equal(peer.connections(), before);
      assert.equal(peer.menu.calls, 1);
    } finally {
      await next.stop();
    }
  } finally {
    await receiver.stop(true);
    peer.close();
    await workspace.cleanup();
  }
}

function checkMenuTrace(batches: Batch[], secrets: string[]) {
  const exported = JSON.stringify(batches);
  for (const secret of [...secrets, "expectedTarget", "Civ7ControllerV1"])
    assert(!exported.includes(secret), "Private menu data reached the trace receiver");

  // Several calls to send are refused. Follow the single dispatched command through the
  // native oRPC spans to its owning services, independently of export order.
  const spans = batches.flatMap((batch) =>
    batch.resourceSpans.flatMap((resource) => resource.scopeSpans.flatMap((scope) => scope.spans))
  );
  const sends = spans.filter(
    (span) =>
      span.name === "controller.exchange" &&
      span.attributes.some(
        ({ key, value }) =>
          key === "controller.method" && value.stringValue === "game.returnToMenuSend"
      )
  );
  assert.equal(sends.length, 1);
  const [send] = sends;
  const trace = spans.filter((span) => span.traceId === send.traceId);
  const owner = spanOwner(new Map(trace.map((span) => [span.spanId, span])));
  const play = owner(send, "service.operation");
  assert(play);
  const operations = owner(play, "service.operation");
  assert(operations);
  const api = owner(operations, "server.operation");
  assert(api);
  for (const span of trace) assert.equal(span.kind, 1, "Expected an internal OTLP span");
  for (const [span, method] of [
    [api, "returnToMenu.send"],
    [operations, "session.sendReturnToMenu"],
    [play, "session.returnToMenu"],
  ] as const) {
    assert.deepEqual(span.attributes, [{ key: "rpc.method", value: { stringValue: method } }]);
  }
}
