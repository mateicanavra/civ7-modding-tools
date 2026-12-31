import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { createLocalClient } from "@civ7/local-api/client";
import { serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { applyGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { STUDIO_RUN_MOD_ID } from "@civ7/studio-run-workspace";
import { buildSwooperStudioMapModFilePlan } from "@swooper/map-realization";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { startDaemon } from "./built-daemon.js";
import { appUiPeer } from "./controller-peer.js";
import { saveWorkspace } from "./shared.js";
import { shellPeer } from "./shell-peer.js";

/** Change the daemon selection under the same caller, target and simulated shell. */
export async function qualifyStudioEntry() {
  const shell = await shellPeer();
  const peer = await appUiPeer((command) => shell.command(command));
  const workspace = await saveWorkspace(undefined, peer);
  const { config, connect } = workspace;
  try {
    await applyGeneratedFilePlan(buildSwooperStudioMapModFilePlan(), {
      outputRoot: join(config.modsDirectory, STUDIO_RUN_MOD_ID),
    });
    await assert.rejects(startDaemon(config, ["--studio", "--studio"]), /Usage/);
    await assert.rejects(startDaemon(config, ["--studio=false"]), /Usage/);
    for (const modsDirectory of [undefined, join(config.repoRoot, "absent")]) {
      await assert.rejects(
        startDaemon({ ...config, modsDirectory }, ["--studio"]),
        /CIV7_MODS_DIR/
      );
    }
    async function open(args: string[]) {
      const daemon = await startDaemon(config, args);
      const client = connect(daemon.origin);
      try {
        const abort = new AbortController();
        const events = await client.studio.eventsWatch({}, { signal: abort.signal });
        const hello = await events.next();
        abort.abort();
        assert(!hello.done && hello.value.type === "hello");
        const { serverInstanceId, serverStartedAt } = await client.operations.current({});
        assert.equal(hello.value.serverInstanceId, serverInstanceId);
        assert.equal(hello.value.serverStartedAt, serverStartedAt);
        const attempt = {
          seed: 43,
          gameSeed: 47,
          worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6, resources: "balanced" },
          setupConfig: { gameOptions: {}, mapOptions: {}, playerOptions: [] },
          canonicalConfig: serializeMapConfigEnvelope({
            ...standardMapConfigs[0],
            id: "studio-current",
          }),
          origin: { serverInstanceId, serverStartedAt },
          requestId: randomUUID(),
        };
        return { daemon, client, attempt, hello: hello.value };
      } catch (error) {
        await daemon.stop();
        throw error;
      }
    }
    {
      const { daemon, client, attempt, hello } = await open([]);
      try {
        assert(!("studioStart" in hello));
        await assert.rejects(client.runInGame.start(attempt), {
          code: "SERVICE_UNAVAILABLE",
          data: {
            requestId: attempt.requestId,
            beforeWrite: true,
            safeFailureCategory: "dependency-unavailable",
            recoveryActions: [],
          },
        });
        await assert.rejects(client.runInGame.status(attempt), { code: "NOT_FOUND" });
        assert.equal(peer.connections(), 0);
      } finally {
        await daemon.stop();
      }
    }
    const { daemon, client, attempt, hello } = await open(["--studio"]);
    let receipt;
    try {
      assert.equal(hello.studioStart, true);
      const guest = createLocalClient({ url: daemon.origin + "/rpc" });
      await assert.rejects(guest.studio.eventsWatch({}), { code: "UNAUTHORIZED" });
      await assert.rejects(guest.runInGame.start(attempt), { code: "UNAUTHORIZED" });
      await assert.rejects(client.control.setupConfig({}), { code: "SERVICE_UNAVAILABLE" });
      assert.equal(peer.connections(), 0);
      const opening = await client.runInGame.start(attempt);
      const deadline = Date.now() + 10000;
      do {
        assert(Date.now() < deadline, "Studio Start did not settle");
        await Bun.sleep(10);
        receipt = await client.runInGame.status(attempt);
      } while (receipt.status === "running");
      assert.equal(receipt.diagnosticsId, opening.diagnosticsId);
      assert.equal(receipt.settled, true);
      assert.equal(receipt.host, "returned-true");
      assert.equal(receipt.status, "uncertain");
      assert.equal(shell.counts().hostCalls, 1);
    } finally {
      await daemon.stop();
    }
    const ordinary = await startDaemon(config);
    try {
      const next = connect(ordinary.origin);
      assert.deepEqual(await next.runInGame.status(attempt), receipt);
      assert.deepEqual(await next.runInGame.start(attempt), receipt);
      assert.equal(shell.counts().hostCalls, 1);
    } finally {
      await ordinary.stop();
    }
    await peer.assertReleased();
  } finally {
    peer.close();
    await workspace.cleanup();
  }
}
