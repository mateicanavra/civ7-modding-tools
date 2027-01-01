import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createLocalClient } from "@civ7/local-api/client";
import { startDaemon } from "./built-daemon.js";
import { invokeCli } from "./cli.js";
import { appUiPeer } from "./controller-peer.js";
import { saveWorkspace } from "./shared.js";
import { shellPeer } from "./shell-peer.js";
import { type Batch, receiveTraces, spanOwner, stopWithDeadline } from "./telemetry.js";

// Use a simulated native menu. Neither a submitted request nor a missing reply
// proves the game process has closed.
export async function qualifyExit() {
  const shell = await shellPeer();
  const peer = await appUiPeer(shell.command);
  const workspace = await saveWorkspace(undefined, peer);
  const { modsDirectory: _mods, ...config } = workspace.config;
  const batches: Batch[] = [];
  const receiver = receiveTraces(batches);
  try {
    const first = await startDaemon({ ...config, tracePort: receiver.port });
    const original = await (async () => {
      const api = workspace.connect(first.origin).exit;
      const guest = createLocalClient({ url: first.origin + "/rpc" }).exit;
      await assert.rejects(guest.prepare({ requestId: randomUUID() }), { code: "UNAUTHORIZED" });
      assert.equal(peer.connections(), 0);
      const stale = await api.prepare({ requestId: randomUUID() });
      assert(stale);
      await assert.rejects(guest.send(stale), { code: "UNAUTHORIZED" });
      await assert.rejects(guest.receipt(stale), { code: "UNAUTHORIZED" });
      await shell.replaceDocument("small");
      assert.equal((await api.send(stale)).dispatch, "not-dispatched");

      const prepared = await invokeCli(config, first.origin, ["exit"], 0);
      assert.equal(prepared.result.status, "prepared");
      const request: typeof stale = prepared.result.request;
      assert.equal(request.action, "exit");
      assert.equal(request.expectedTarget.target.realm, "shell");
      assert.notEqual(request.expectedTarget.target.boot, stale.expectedTarget.target.boot);
      assert.equal(shell.exitCalls(), 0);
      shell.setCanExit(false);
      const denied = await invokeCli(
        config,
        first.origin,
        ["exit", "--send", JSON.stringify(request)],
        1
      );
      assert.equal(denied.result.dispatch, "not-dispatched");
      shell.setCanExit(true);
      assert.equal((await api.send(request)).dispatch, "not-dispatched");
      assert.equal(shell.exitCalls(), 0);

      const accepted = await invokeCli(config, first.origin, ["exit", "--now"], 0);
      assert.equal(accepted.result.dispatch, "sent");
      assert.equal(accepted.result.reason, "exit-requested");
      assert.equal(shell.exitCalls(), 1);

      await shell.replaceDocument("small");
      shell.loseNextExitReply();
      const lost = await invokeCli(config, first.origin, ["exit", "--now"], 1);
      const frozen: typeof stale = lost.result.request;
      assert.equal(frozen.action, "exit");
      assert.equal(lost.result.dispatch, "indeterminate");
      assert.equal(lost.result.reason, "dispatch-unverified");
      assert.equal(shell.exitCalls(), 2);
      assert.deepEqual(shell.counts(), { setupCalls: 0, hostCalls: 0 });
      return { frozen, lost, sent: accepted.result.request as typeof stale };
    })().finally(() => stopWithDeadline(first.stop));
    checkExitTrace(batches, [
      config.token,
      config.repoRoot,
      original.frozen.requestId,
      original.frozen.expectedTarget.target.boot,
    ]);
    await peer.assertReleased();
    const before = peer.connections();
    const next = await startDaemon(config);
    try {
      const client = workspace.connect(next.origin);
      const { frozen, lost, sent } = original;
      assert.deepEqual(await client.exit.receipt(sent), {
        requestId: sent.requestId,
        dispatch: "sent",
        reason: "exit-requested",
      });
      const checked = await invokeCli(
        config,
        next.origin,
        ["exit", "--receipt", JSON.stringify(frozen)],
        1
      );
      assert.deepEqual(checked, lost);
      assert.equal((await client.exit.send(frozen)).dispatch, "indeterminate");
      const other = {
        ...frozen,
        expectedTarget: { ...frozen.expectedTarget, serverInstanceId: next.serverInstanceId },
      };
      assert.equal(await client.exit.receipt(other), null);
      assert.equal((await client.exit.send(other)).reason, "request-conflict");
      assert.equal((await client.operations.current({})).serverInstanceId, next.serverInstanceId);
      assert.equal(peer.connections(), before);
      assert.equal(shell.exitCalls(), 2);
    } finally {
      await next.stop();
    }
  } finally {
    await receiver.stop(true);
    peer.close();
    await workspace.cleanup();
  }
}

function checkExitTrace(batches: Batch[], secrets: string[]) {
  const exported = JSON.stringify(batches);
  for (const value of [...secrets, "expectedTarget", "Civ7ControllerV1"])
    assert(!exported.includes(value), "Private exit data reached the trace receiver");

  const spans = batches.flatMap((batch) =>
    batch.resourceSpans.flatMap((resource) => resource.scopeSpans.flatMap((scope) => scope.spans))
  );
  const sent = spans.filter(
    (span) =>
      span.name === "controller.exchange" &&
      span.attributes.some(
        ({ key, value }) =>
          key === "controller.method" && value.stringValue === "shell.exitToDesktop"
      ) &&
      span.attributes.some(
        ({ key, value }) => key === "controller.outcome" && value.stringValue === "dispatched"
      )
  );
  assert.equal(sent.length, 1);
  const [exchange] = sent;
  const trace = spans.filter((span) => span.traceId === exchange.traceId);
  const owner = spanOwner(new Map(trace.map((span) => [span.spanId, span])));
  const operations = owner(exchange, "service.operation");
  assert(operations);
  assert.equal(owner(operations, "service.operation"), undefined, "Exit has no Play invocation");
  const api = owner(operations, "server.operation");
  assert(api);
  for (const span of [api, operations])
    assert.deepEqual(span.attributes, [{ key: "rpc.method", value: { stringValue: "exit.send" } }]);
}
