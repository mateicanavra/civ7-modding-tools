import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { createLocalClient } from "@civ7/local-api/client";
import {
  connectStudio,
  findStudio,
  publishStudio,
  studioTarget,
} from "@civ7/local-api/studio-host";
import { serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { standardMapConfigs } from "@swooper/swooper-physics/catalog";
import { startDaemon } from "../../server.js";
import { isolatedCli } from "./cli.js";
import { holdSave, saveWorkspace } from "./shared.js";

function editor(origin: string) {
  return createLocalClient({
    url: origin + "/rpc",
    headers: { Origin: origin, "Sec-Fetch-Site": "same-origin" },
  });
}

// Keep the browser and CLI on the same live writer. Sharing the records directory
// alone would only give the second reader an uncertain projection of this Save.
export async function verifyStudioAuthority() {
  const workspace = await saveWorkspace();
  const { repoRoot, modsDirectory, tunerPort, token } = workspace.config;
  const root = join(repoRoot, "editor");
  const browser = pathToFileURL(root + sep);
  const savedConfigsRoot = join(repoRoot, "saves");
  const appResourcesRoot = join(repoRoot, "resources");
  const f = await holdSave(workspace, "river-trial", async (config) => {
    await mkdir(join(root, "assets"), { recursive: true });
    await writeFile(join(root, "index.html"), "<html><head></head><body>Studio</body></html>");
    await mkdir(savedConfigsRoot);
    await mkdir(appResourcesRoot);
    return startDaemon({ ...config, savedConfigsRoot, appResourcesRoot }, ["--studio"], browser);
  });
  const { origin, serverInstanceId } = f.daemon;
  const port = new URL(origin).port;
  const env = {
    STUDIO_DEV_PORT: port,
    CIV7_TUNER_PORT: String(tunerPort),
    CIV7_MODS_DIR: modsDirectory,
    CIV7_SAVED_CONFIGS_DIR: savedConfigsRoot,
    CIV7_APP_RESOURCES_DIR: appResourcesRoot,
  };
  try {
    const target = studioTarget(repoRoot, env);
    assert.equal(target.editor, origin);
    assert.equal(target.url, origin + "/rpc");
    const cli = await isolatedCli(repoRoot, env);
    const first = editor(origin);
    const [issuer, direct] = await Promise.all([
      first.operations.current({}),
      f.client.operations.current({}),
    ]);
    assert.equal(issuer.serverInstanceId, direct.serverInstanceId);
    assert.equal(issuer.serverStartedAt, direct.serverStartedAt);
    const requestId = randomUUID();
    const expected = {
      origin: { serverInstanceId, serverStartedAt: issuer.serverStartedAt },
      canonicalConfig: serializeMapConfigEnvelope({
        ...standardMapConfigs[0],
        id: "river-trial",
        name: "River Trial",
      }),
      intent: "create" as const,
    };
    const lookup = { requestId, expected };
    const unpublish = await publishStudio(target, { token, serverInstanceId });
    const abort = new AbortController();
    try {
      assert.equal(issuer.serverInstanceId, serverInstanceId);
      const events = await first.studio.eventsWatch({}, { signal: abort.signal });
      const hello = await events.next();
      assert(!hello.done && hello.value.type === "hello" && hello.value.studioStart);
      assert.equal(hello.value.serverInstanceId, serverInstanceId);
      assert.equal(hello.value.serverStartedAt, issuer.serverStartedAt);
      assert.equal(f.connections(), 0);
      const save = { requestId, ...expected };
      const foreign = await fetch(target.url + "/saveDeploy/start", {
        method: "POST",
        headers: { Origin: "https://example.invalid", "Content-Type": "application/json" },
        body: JSON.stringify({ json: save }),
        redirect: "error",
      });
      assert.equal(foreign.status, 403);
      await assert.rejects(first.saveDeploy.status(lookup), { code: "NOT_FOUND" });
      await first.saveDeploy.start(save);
      const changed = await events.next();
      assert(!changed.done && changed.value.type === "operation");
      assert.deepEqual(await f.verifyHeld(requestId), expected.origin);
      const pair = await findStudio(target);
      assert(pair);
      await connectStudio(target, pair, true);
      const reopened = editor(origin);
      const held = await reopened.saveDeploy.status(lookup);
      assert(held.status === "running" && held.phase === "deploying");
      const [automatic, again, bearer] = await Promise.all([
        cli.current(),
        reopened.operations.current({}),
        f.client.operations.current({}),
      ]);
      for (const current of [automatic, again, bearer]) {
        assert.equal(current.serverInstanceId, serverInstanceId);
        assert.equal(current.serverStartedAt, issuer.serverStartedAt);
        assert.deepEqual(current.saveDeploy.active, held);
      }
      assert(!JSON.stringify([hello.value, changed.value, automatic, again, held]).includes(token));
      abort.abort();
      await cli.verifyIsolation();
      assert.deepEqual(await first.saveDeploy.status(lookup), held);
    } finally {
      abort.abort();
      unpublish();
    }
    // Stop accepting work while the catalog read is held. Only the new host
    // can answer after drain, and it must authenticate callers independently.
    const stop = f.daemon.stop();
    f.release();
    await stop;
    await cli.verifyDisconnected();
    const replacement = randomUUID();
    const next = await startDaemon(
      { ...f.config, port: Number(port), token: replacement, savedConfigsRoot, appResourcesRoot },
      ["--studio"],
      browser
    );
    try {
      assert.equal(next.origin, origin);
      assert.notEqual(next.serverInstanceId, serverInstanceId);
      const close = await publishStudio(target, {
        token: replacement,
        serverInstanceId: next.serverInstanceId,
      });
      try {
        await assert.rejects(f.client.operations.current({}), { code: "UNAUTHORIZED" });
        const restored = editor(next.origin);
        const current = await cli.current();
        assert.equal(current.serverInstanceId, next.serverInstanceId);
        await assert.rejects(restored.saveDeploy.start({ ...expected, requestId: randomUUID() }), {
          code: "CONFLICT",
        });
        const receipt = await restored.saveDeploy.status(lookup);
        assert(receipt.status === "complete" && receipt.saved && receipt.deployed);
        assert.deepEqual(current.saveDeploy.recent, [receipt]);
        await assert.rejects(
          restored.saveDeploy.status({
            requestId,
            expected: {
              ...expected,
              origin: {
                serverInstanceId: next.serverInstanceId,
                serverStartedAt: current.serverStartedAt,
              },
            },
          }),
          { code: "NOT_FOUND" }
        );
        assert.equal(f.attempts(), 1);
        assert.equal(f.connections(), 0);
        await f.verifyInstalled(modsDirectory);
      } finally {
        close();
      }
    } finally {
      await next.stop();
    }
  } finally {
    await f.close();
  }
  console.log(
    "Shared Studio verified one live Save across editor and CLI, rotated credentials and exact recovery."
  );
}
