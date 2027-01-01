import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createLocalClient } from "@civ7/local-api/client";
import { startDaemon } from "./built-daemon.js";
import { controllerPeer } from "./controller-peer.js";
import { saveWorkspace } from "./shared.js";

export async function qualifyBegin() {
  const peer = await controllerPeer();
  const workspace = await saveWorkspace(undefined, peer);
  const { modsDirectory: _mods, ...config } = workspace.config;
  try {
    const first = await startDaemon(config);
    const requestId = randomUUID();
    const original = await (async () => {
      const client = workspace.connect(first.origin);
      const guest = createLocalClient({ url: first.origin + "/rpc" });
      await assert.rejects(guest.begin.prepare({ requestId }), { code: "UNAUTHORIZED" });
      assert.equal(await client.begin.prepare({ requestId }), null);
      peer.begin.waiting = true;
      peer.begin.loaded = false;
      assert.equal(await client.begin.prepare({ requestId }), null);
      peer.begin.loaded = true;
      peer.begin.skip = true;
      assert.equal(await client.begin.prepare({ requestId }), null);
      peer.begin.skip = false;
      const stale = await client.begin.prepare({ requestId: randomUUID() });
      assert(stale);
      await peer.replaceDocument();
      assert.equal((await client.begin.send(stale)).dispatch, "not-dispatched");
      const request = await client.begin.prepare({ requestId });
      assert(request);
      await assert.rejects(guest.begin.send(request), { code: "UNAUTHORIZED" });
      await assert.rejects(client.begin.send({ ...request, ...{ playerId: 0 } }), {
        code: "BAD_REQUEST",
      });
      await assert.rejects(client.restart.send(request), { code: "BAD_REQUEST" });
      peer.begin.waiting = false;
      assert.equal(
        (await client.begin.send({ ...request, requestId: randomUUID() })).dispatch,
        "not-dispatched"
      );
      assert.equal(peer.begin.calls, 0);
      peer.begin.waiting = true;
      const result = await client.begin.send(request);
      assert.deepEqual(result, { requestId, dispatch: "sent", reason: "begin-dispatched" });
      assert.equal(peer.begin.calls, 1);
      assert.equal(peer.begin.panelReads, 0);
      assert.equal(peer.restart.calls, 0);
      assert.equal(peer.operations.includes("game.turnObserve"), false);
      assert.equal(peer.operations.filter((op) => op === "game.beginSend").length, 1);
      return { request, result };
    })().finally(first.stop);
    await peer.assertReleased();
    const before = peer.connections();
    const next = await startDaemon(config);
    try {
      const client = workspace.connect(next.origin);
      assert.deepEqual(await client.begin.receipt(original.request), original.result);
      assert.deepEqual(await client.begin.send(original.request), original.result);
      assert.equal(
        (await client.begin.send({ ...original.request, requestId: randomUUID() })).reason,
        "target-changed"
      );
      assert.equal(peer.connections(), before);
      assert.equal(peer.begin.calls, 1);
    } finally {
      await next.stop();
    }
  } finally {
    peer.close();
    await workspace.cleanup();
  }
}
