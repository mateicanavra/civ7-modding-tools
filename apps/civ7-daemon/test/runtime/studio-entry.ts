import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createLocalClient } from "@civ7/local-api/client";
import { serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { startDaemon } from "./built-daemon.js";
import { appUiPeer } from "./controller-peer.js";
import { installDraftController } from "./draft-controller.js";
import { riverTrial } from "./river-trial.js";
import { saveWorkspace } from "./shared.js";
import { shellPeer } from "./shell-peer.js";

/** Change the daemon selection under the same caller, target and simulated shell. */
export async function qualifyStudioEntry() {
  const shell = await shellPeer();
  const peer = await appUiPeer((command) => shell.command(command));
  const workspace = await saveWorkspace(undefined, peer);
  const { config, connect } = workspace;
  try {
    const savedConfigsRoot = await riverTrial(config.repoRoot);
    await assert.rejects(startDaemon(config, ["--studio", "--studio"]), /Usage/);
    await assert.rejects(startDaemon(config, ["--studio=false"]), /Usage/);
    for (const modsDirectory of [undefined, join(config.repoRoot, "absent")]) {
      await assert.rejects(
        startDaemon({ ...config, modsDirectory }, ["--studio"]),
        /CIV7_MODS_DIR/
      );
    }
    async function open(args: string[]) {
      const daemon = await startDaemon({ ...config, savedConfigsRoot }, args);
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
      assert.equal(peer.connections(), 0);
      async function submit(input: typeof attempt) {
        const opening = await client.runInGame.start(input);
        const deadline = Date.now() + 10000;
        let settled;
        do {
          assert(Date.now() < deadline, "Studio Start did not settle");
          await Bun.sleep(10);
          settled = await client.runInGame.status(input);
        } while (settled.status === "running");
        assert.equal(settled.diagnosticsId, opening.diagnosticsId);
        assert.equal(settled.settled, true);
        return settled;
      }

      const absent = await submit({ ...attempt, requestId: randomUUID() });
      assert.deepEqual(absent.setupIssue, { check: "controller-missing" });
      assert.equal(absent.host, "withheld");
      assert.equal(peer.connections(), 0);

      const root = await installDraftController(config.modsDirectory);
      const script = join(root, "maps/studio-run.js");
      const original = await readFile(script);
      const saved = {
        ...attempt,
        setupConfig: {
          ...attempt.setupConfig,
          savedConfig: {
            id: "river-trial",
            displayName: "River Trial",
            fileName: "River Trial.Civ7Cfg",
          },
        },
      };
      shell.setRegistered(false);
      const disabled = await submit({ ...saved, requestId: randomUUID() });
      assert.deepEqual(disabled.setupIssue, { check: "module-civ7-controller" });
      assert.equal(disabled.setupWrites, "none");
      assert.equal(disabled.status, "failed");
      assert.equal(disabled.host, "withheld");
      assert.deepEqual(shell.counts(), { setupCalls: 0, hostCalls: 0 });
      assert(original.equals(await readFile(script)), "Refused attempt changed the script");

      shell.setRegistered(true);
      shell.setSavedMods(["unavailable-fixture"]);
      const incompatible = await submit({ ...saved, requestId: randomUUID() });
      assert.deepEqual(incompatible.setupIssue, { check: "saved-mod-incompatible" });
      assert.equal(incompatible.setupWrites, "none");
      assert.equal(incompatible.status, "failed");
      assert.equal(incompatible.host, "withheld");
      assert.deepEqual(shell.counts(), { setupCalls: 0, hostCalls: 0 });
      assert(original.equals(await readFile(script)), "Incompatible setup replaced the draft");

      shell.setSavedMods([]);
      receipt = await submit(attempt);
      assert.deepEqual(await readdir(config.modsDirectory), ["civ7-controller"]);
      assert(!original.equals(await readFile(script)), "Draft script was not installed");
      assert.equal(receipt.host, "returned-true");
      assert.equal(receipt.status, "acknowledged");
      assert.equal(receipt.phase, "acknowledged");
      assert.equal("safeFailureCategory" in receipt, false);
      assert.deepEqual(receipt.recoveryActions, []);
      assert.equal(shell.counts().hostCalls, 1);

      // The file loads successfully but its setup drops the still-enabled Controller.
      shell.clearConfiguredModsOnLoad();
      const afterLoad = await submit({ ...saved, requestId: randomUUID() });
      assert.deepEqual(afterLoad.setupIssue, disabled.setupIssue);
      assert.equal(afterLoad.setupWrites, "observed");
      assert.equal(afterLoad.status, "uncertain");
      assert.equal(afterLoad.host, "withheld");
      assert.equal(afterLoad.preHostSetup, undefined);
      assert.deepEqual(shell.counts(afterLoad.requestId), { setupCalls: 1, hostCalls: 0 });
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
