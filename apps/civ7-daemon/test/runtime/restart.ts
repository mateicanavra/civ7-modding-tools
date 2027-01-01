import { spyOn } from "bun:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createLocalClient } from "@civ7/local-api/client";
import { startDaemon, storage } from "./built-daemon.js";
import { controllerPeer } from "./controller-peer.js";
import { saveWorkspace } from "./shared.js";

// Lose the HTTP response after the emitted Controller calls Network.restartGame.
// Only the second case also loses the terminal SQLite update.
async function lostRestart(loseSettlement: boolean) {
  const peer = await controllerPeer();
  const workspace = await saveWorkspace(undefined, peer);
  const requestId = randomUUID();
  const abort = new AbortController();
  let attemptedSettlement = 0;
  const create = storage.createOperationRecords;
  const intercept = spyOn(storage, "createOperationRecords").mockImplementation((directory) => {
    const records = create(directory);
    const write = records.write;
    records.write = async (record, revision) => {
      if (
        record.key.kind === "restart" &&
        record.key.requestId === requestId &&
        revision !== null
      ) {
        attemptedSettlement++;
        abort.abort();
        if (loseSettlement) throw new Error("Lost restart settlement");
      }
      return write(record, revision);
    };
    return records;
  });
  try {
    const first = await startDaemon(workspace.config);
    const client = workspace.connect(first.origin);
    const input = await (async () => {
      const guest = createLocalClient({ url: first.origin + "/rpc" });
      await assert.rejects(guest.restart.target({}), { code: "UNAUTHORIZED" });
      const expectedTarget = await client.restart.target({});
      assert(expectedTarget);
      const attempt = { requestId, expectedTarget };
      const before = peer.operations.length;
      await assert.rejects(guest.restart.send(attempt), { code: "UNAUTHORIZED" });
      await assert.rejects(client.restart.send({ ...attempt, ...{ mapSeed: 1 } }), {
        code: "BAD_REQUEST",
      });
      assert.equal(await client.restart.receipt(attempt), null);
      assert.equal(peer.operations.length, before);

      if (!loseSettlement) {
        for (const flag of ["saved", "multiplayer"] as const) {
          peer.restart[flag] = true;
          const refusal = await client.restart.send({ ...attempt, requestId: randomUUID() });
          assert.equal(refusal.dispatch, "not-dispatched");
          peer.restart[flag] = false;
        }
        assert.equal(peer.restart.calls, 0);
      }
      await assert.rejects(client.restart.send(attempt, { signal: abort.signal }));
      return attempt;
    })().finally(first.stop);
    await peer.assertReleased();
    assert.equal(attemptedSettlement, 1);
    assert.equal(peer.restart.calls, 1);
    const connections = peer.connections();
    const reads = peer.operations.length;
    const next = await startDaemon(workspace.config);
    try {
      const restored = workspace.connect(next.origin);
      const receipt = await restored.restart.receipt(input);
      assert(receipt);
      assert.equal(receipt.requestId, requestId);
      assert.equal(receipt.dispatch, loseSettlement ? "indeterminate" : "sent");
      assert.deepEqual(await restored.restart.send(input), receipt);
      const changed = {
        requestId,
        expectedTarget: { ...input.expectedTarget, serverInstanceId: "different" },
      };
      assert.equal(await restored.restart.receipt(changed), null);
      assert.equal((await restored.restart.send(changed)).reason, "request-conflict");
      assert.equal(peer.connections(), connections);
      assert.equal(peer.operations.length, reads);
      assert.equal(peer.restart.calls, 1);
    } finally {
      await next.stop();
    }
  } finally {
    intercept.mockRestore();
    peer.close();
    await workspace.cleanup();
  }
}

export async function qualifyRestart() {
  await lostRestart(false);
  await lostRestart(true);
}
