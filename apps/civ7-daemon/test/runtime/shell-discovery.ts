import assert from "node:assert/strict";
import { createSharedController } from "@civ7/controller-link";
import { acquireLocalSocketCiv7Tuner } from "@civ7/tuner/providers/local-socket";
import { Effect } from "effect";
import { createStudioStart } from "../../src/runtime/adapters/studio-start.js";
import { installed, request } from "../adapters/studio-fixture.js";
import { appUiPeer } from "./controller-peer.js";
import { shellPeer } from "./shell-peer.js";

// Interrupt the same interval twice. Only a lost socket should invalidate the
// inspected shell target, even when the document and App UI state stay put.
export async function qualifyShellDiscovery() {
  for (const drop of [false, true]) {
    const shell = await shellPeer();
    await shell.replaceDocument("small");
    let loseNextReply = false;
    let commands = 0;
    const peer = await appUiPeer(async (command) => {
      commands++;
      const output = await shell.command(command);
      if (!loseNextReply) return output;
      loseNextReply = false;
      return null; // appUiPeer closes the actual loopback socket.
    });
    try {
      const check = Effect.gen(function* () {
        const connection = yield* acquireLocalSocketCiv7Tuner({
          host: "127.0.0.1",
          port: peer.port,
          env: {},
        });
        const controller = createSharedController(connection);
        const attempt = createStudioStart(() => controller).forAttempt();
        const session = yield* Effect.promise(() => attempt.prepare(request));
        const apply = session.apply;
        assert(apply);
        assert.deepEqual(shell.counts(), { setupCalls: 0, hostCalls: 0 });

        const inspected = commands;
        loseNextReply = drop;
        const result = yield* controller.instance.ping({ requestId: "poll", realm: "game" });
        assert.deepEqual(result, { status: drop ? "indeterminate" : "unavailable" });
        assert.equal(commands, inspected + 1);
        assert.equal(peer.connections(), 1);

        const setup = yield* Effect.promise(() => apply(installed));
        const host = yield* Effect.promise(() => session.hostStart(installed));
        if (drop) {
          assert.deepEqual(setup, { setupWrites: "none", ready: false });
          assert.equal(host, "withheld");
          assert.equal(peer.connections(), 2);
          assert.equal(commands, inspected + 1);
          assert.deepEqual(shell.counts(), { setupCalls: 0, hostCalls: 0 });
        } else {
          assert.deepEqual(setup, { setupWrites: "observed", ready: true });
          assert.equal(host, "returned-true");
          assert.equal(peer.connections(), 1);
          assert.deepEqual(shell.counts(), { setupCalls: 11, hostCalls: 1 });
        }
      });
      await Effect.runPromise(Effect.scoped(check));
      await peer.assertReleased();
    } finally {
      peer.close();
    }
  }
}
