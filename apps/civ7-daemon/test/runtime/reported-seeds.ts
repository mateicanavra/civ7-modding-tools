import assert from "node:assert/strict";
import { createLocalClient } from "@civ7/local-api/client";
import { startDaemon } from "./built-daemon.js";
import { controllerPeer } from "./controller-peer.js";
import { saveWorkspace } from "./shared.js";

/** Exercise the built API and game document over the same managed socket as liveWatch. */
export async function qualifyReportedSeeds() {
  const peer = await controllerPeer();
  const workspace = await saveWorkspace(undefined, peer);
  try {
    const daemon = await startDaemon(workspace.config, ["--studio"]);
    try {
      const client = workspace.connect(daemon.origin);
      const guest = createLocalClient({ url: daemon.origin + "/rpc" });
      const watching = new AbortController();
      const stream = await client.studio.liveWatch({}, { signal: watching.signal });
      const first = await stream.next();
      watching.abort();
      assert(!first.done && first.value.state.status === "ok");
      const { observedTarget } = first.value.state;
      assert(observedTarget);
      const { target } = observedTarget;
      const read = () => client.control.reportedSeeds({ observedTarget });
      const unavailable = { code: "SERVICE_UNAVAILABLE" };
      assert(!peer.operations.includes("game.mapSummary"));
      const initial = peer.operations.length;
      await assert.rejects(guest.control.reportedSeeds({ observedTarget }), {
        code: "UNAUTHORIZED",
      });
      await assert.rejects(client.control.reportedSeeds({ observedTarget, ...{ playerId: 1 } }), {
        code: "BAD_REQUEST",
      });
      await assert.rejects(
        client.control.reportedSeeds({
          observedTarget: { ...observedTarget, serverInstanceId: "another" },
        }),
        unavailable
      );
      assert.equal(peer.operations.length, initial);
      await assert.rejects(
        client.control.reportedSeeds({
          observedTarget: { ...observedTarget, target: { ...target, epoch: target.epoch + 1 } },
        }),
        unavailable
      );
      assert.deepEqual(peer.operations.slice(initial), ["instance.ping"]);

      const before = peer.operations.length;
      const started = Date.now();
      const pair = await read();
      const time = Date.parse(pair.observedAt);
      assert(time >= started && time <= Date.now());
      // The native summary includes script and loading state. Keep both out of this projection.
      assert.deepEqual(pair, {
        observedTarget,
        turn: 41,
        observedAt: new Date(time).toISOString(),
        mapSeed: 0,
        gameSeed: -42,
      });
      assert.deepEqual(peer.operations.slice(before), [
        "instance.ping",
        "game.turnObserve",
        "game.mapSummary",
        "instance.ping",
      ]);
      delete peer.seeds.gameSeed;
      await assert.rejects(read(), unavailable);
      peer.seeds.gameSeed = 0;
      delete peer.seeds.mapSeed;
      await assert.rejects(read(), unavailable);
      peer.seeds.mapSeed = -2147483648;
      peer.replaceBeforeSummaryReply();
      await assert.rejects(read(), unavailable);
      const replaced = peer.operations.length;
      await assert.rejects(read(), unavailable);
      assert.deepEqual(peer.operations.slice(replaced), ["instance.ping"]);
      assert.equal(peer.connections(), 1);
      assert.deepEqual(peer.calls, []);
    } finally {
      await daemon.stop();
    }
    await peer.assertReleased();
  } finally {
    peer.close();
    await workspace.cleanup();
  }
}
