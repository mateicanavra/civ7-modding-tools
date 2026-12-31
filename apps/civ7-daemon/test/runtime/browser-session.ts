import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { isMapConfigEnvelope } from "@civ7/mapgen-config";
import { canonicalValueDigest, SWOOPER_PHYSICS_MOD_ID } from "@civ7/studio-run-workspace";
import { MAP_CONFIG_CATALOG_IDS } from "@swooper/swooper-physics/authoring";
import { startDaemon } from "../../server.js";
import { controllerPeer } from "./controller-peer.js";
import { sharedFixture } from "./shared.js";

const token = process.env.CIV7_LOCAL_API_TOKEN;
assert(token, "The browser fixture needs its own token.");
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
const lines = input[Symbol.asyncIterator]();
async function receive(phase: string) {
  const line = await lines.next();
  assert(!line.done, `Studio closed before ${phase}`);
  const message = JSON.parse(line.value);
  assert.equal(message.phase, phase);
  return message;
}

const peer = await controllerPeer();
function verifyMutations(active: boolean[]) {
  assert.deepEqual(
    peer.operations.filter((op) =>
      ["game.autoplayStart", "game.autoplayConfigure", "game.autoplayStop"].includes(op)
    ),
    active.map((value) => (value ? "game.autoplayStart" : "game.autoplayStop"))
  );
  assert.deepEqual(
    peer.calls.filter(([key]) => key === "active"),
    active.map((value) => ["active", value])
  );
}

try {
  const fixture = await sharedFixture(token, peer, "river-trial");
  let replacement: Awaited<ReturnType<typeof startDaemon>> | undefined;
  try {
    console.log(JSON.stringify({ origin: fixture.daemon.origin }));
    const { requestId } = await receive("deploying");
    assert(typeof requestId === "string" && requestId.length > 0);
    const issuer = await fixture.verifyHeld(requestId);
    const { origin } = fixture.daemon;
    const config = { ...fixture.config, port: Number(new URL(origin).port) };
    // Shutdown ends the original event stream before the held catalog read can
    // finish. The mounted editor must recover from a different daemon.
    const shutdown = fixture.daemon.stop();
    fixture.release();
    await shutdown;
    replacement = await startDaemon(config);
    assert.equal(replacement.origin, origin);
    const restored = fixture.connect(replacement.origin);
    const state = await restored.operations.current({});
    assert.notEqual(state.serverInstanceId, issuer.serverInstanceId);
    assert.equal(state.saveDeploy.active, null);
    assert.deepEqual(
      (await readdir(fixture.catalog)).sort(),
      [...fixture.members, "river-trial.config.json"].sort()
    );
    const installedMaps = join(fixture.config.modsDirectory, SWOOPER_PHYSICS_MOD_ID, "maps");
    assert.deepEqual(
      (await readdir(installedMaps)).filter((file) => file.endsWith(".js")).sort(),
      [...MAP_CONFIG_CATALOG_IDS, "river-trial"].map((id) => id + ".js").sort()
    );
    const canonicalConfig: unknown = JSON.parse(await readFile(fixture.source, "utf8"));
    assert(isMapConfigEnvelope(canonicalConfig));
    assert.equal(canonicalConfig.id, "river-trial");
    assert.equal(canonicalConfig.name, "River Trial");
    // A fresh path alone cannot distinguish creating a resource from updating it.
    const receipt = await restored.saveDeploy.status({
      requestId,
      expected: { intent: "create", canonicalConfig, origin: issuer },
    });
    assert.equal(receipt.requestId, requestId);
    assert.equal(receipt.status, "complete");
    assert.deepEqual(state.saveDeploy.recent, [receipt]);
    await assert.rejects(
      restored.saveDeploy.status({
        requestId,
        expected: {
          intent: "current",
          canonicalConfig,
          origin: issuer,
          startingCopy: { digest: canonicalValueDigest(canonicalConfig), mustExist: true },
        },
      }),
      { code: "NOT_FOUND" }
    );
    assert.equal(peer.connections(), 0);
    console.log(JSON.stringify({ phase: "deploying", requestId }));
    await receive("saved");
    await fixture.verifyComplete(requestId);
    console.log(JSON.stringify({ phase: "saved" }));

    await receive("reviewed");
    assert(peer.operations.includes("game.autoplayObserve"));
    verifyMutations([]);
    assert.deepEqual(peer.calls, []);
    console.log(JSON.stringify({ phase: "reviewed" }));

    await receive("active");
    verifyMutations([true]);
    const { result: history } = await fixture.cli(["autoplay", "--action", "start-receipt"], 0);
    const start = history.receipt;
    assert.equal(start.status, "confirmed");
    assert.equal(start.reason, "activated");
    assert.equal(start.dispatch, "sent");
    assert.equal(start.after.isActive, true);
    assert.equal(start.after.turns, 20);
    const { result: current } = await fixture.cli(["autoplay"], 0);
    assert.equal(current.reason, "active");
    assert.deepEqual(current.before, start.after);
    verifyMutations([true]);
    const { result: stopped } = await fixture.cli(["autoplay", "--action", "stop"], 0);
    assert.equal(stopped.status, "confirmed");
    assert.equal(stopped.dispatch, "sent");
    assert.equal(stopped.reason, "control-returned");
    assert.equal(stopped.after.isActive, false);
    assert.equal(stopped.after.playerId, 0);
    console.log(JSON.stringify({ phase: "active", requestId: start.requestId }));

    // Keep counting through Studio's review of the prior receipt and browser teardown.
    assert((await lines.next()).done);
    assert.equal(fixture.attempts(), 1);
  } finally {
    try {
      await replacement?.stop();
    } finally {
      await fixture.close();
    }
  }
  await peer.assertReleased();
  verifyMutations([true, false]);
} finally {
  input.close();
  peer.close();
}
