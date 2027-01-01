import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildSwooperStudioMapModFilePlan, mapHosts } from "@civ7/map-realization";
import { canonicalMapConfigDigest } from "@civ7/mapgen-catalog/digest";
import { mapCatalog } from "@civ7/mapgen-catalog/editor";
import { serializeMapConfigEnvelope } from "@civ7/mapgen-config";
import { applyGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import { STUDIO_RUN_MOD_ID } from "@civ7/studio-run-workspace";
import { startDaemon } from "./built-daemon.js";
import { appUiPeer } from "./controller-peer.js";
import { saveWorkspace, settledSave } from "./shared.js";
import { shellPeer } from "./shell-peer.js";

// Same document ID, two declared products, one authenticated Save and draft Run.
export async function qualifyMapProducts() {
  const shell = await shellPeer();
  const peer = await appUiPeer(shell.command);
  const workspace = await saveWorkspace(undefined, peer);
  const { config, connect } = workspace;
  const id = "shared-draft";
  try {
    const slot = join(config.modsDirectory, STUDIO_RUN_MOD_ID);
    await applyGeneratedFilePlan(buildSwooperStudioMapModFilePlan(), { outputRoot: slot });
    const cases = mapHosts.map(({ recipeId, project }) => {
      const entry = mapCatalog.get(recipeId);
      const canonicalConfig = serializeMapConfigEnvelope({ ...entry.defaultCanonicalConfig, id });
      return {
        recipeId,
        project,
        canonicalConfig,
        directory: join(config.repoRoot, project.directory),
      };
    });
    assert(cases.length >= 2);
    for (const { recipeId, project, directory } of cases) {
      await mkdir(directory, { recursive: true });
      for (const member of project.memberIds) {
        const envelope = mapCatalog.choice(member);
        assert.equal(envelope.recipe, recipeId);
        await writeFile(join(directory, member + ".config.json"), JSON.stringify(envelope));
      }
    }
    const recover: Array<(client: ReturnType<typeof connect>) => Promise<void>> = [];
    const daemon = await startDaemon(config, ["--studio"]);
    try {
      const client = connect(daemon.origin);
      const { serverStartedAt, serverInstanceId } = await client.operations.current({});
      const origin = { serverStartedAt, serverInstanceId };
      for (const { canonicalConfig } of cases) {
        const expected = { origin, canonicalConfig, intent: "create" as const };
        const requestId = randomUUID();
        await client.saveDeploy.start({ requestId, ...expected });
        const receipt = await settledSave(client, { requestId, expected });
        assert.equal(receipt.status, "complete");
        recover.push(async (next) => {
          assert.deepEqual(await next.saveDeploy.status({ requestId, expected }), receipt);
        });
      }
      const { configs, incomplete } = await client.authoring.mapConfigs({});
      assert.equal(incomplete, false);
      assert.equal(configs.filter((c) => c.id === id).length, cases.length);
      let hostCalls = 0;
      for (const { recipeId, canonicalConfig, directory } of cases) {
        const saved = join(directory, id + ".config.json");
        const text = await readFile(saved, "utf8");
        assert.deepEqual(JSON.parse(text), canonicalConfig);
        const copy = { configId: id, digest: canonicalMapConfigDigest(canonicalConfig) };
        assert.equal((await client.saveDeploy.checkInstallation(copy)).result, "unavailable");
        const check = () => client.saveDeploy.checkInstallation({ ...copy, recipe: recipeId });
        assert.equal((await check()).result, "matches");
        await shell.replaceDocument("small");
        const attempt = {
          origin,
          requestId: randomUUID(),
          canonicalConfig,
          seed: -1486618096,
          gameSeed: 0,
          worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6 },
          setupConfig: { gameOptions: {}, mapOptions: {}, playerOptions: [] },
        };
        async function run(input: typeof attempt) {
          let receipt = await client.runInGame.start(input);
          const deadline = Date.now() + 15000;
          while (receipt.status === "running") {
            assert(Date.now() < deadline, "Draft Run did not settle");
            await Bun.sleep(10);
            receipt = await client.runInGame.status(input);
          }
          return receipt;
        }
        const row = join(slot, "config/config.xml");
        const registration = await readFile(row);
        await writeFile(row, "changed registration");
        const refused = { ...attempt, requestId: randomUUID() };
        const failure = await run(refused);
        assert.equal(failure.status, "failed");
        assert.equal(failure.host, "withheld");
        assert.equal(failure.setupWrites, "none");
        assert.equal(shell.counts(refused.requestId).setupCalls, 0);
        assert.equal(shell.counts().hostCalls, hostCalls);
        assert.equal(await readFile(row, "utf8"), "changed registration");
        await writeFile(row, registration);
        const receipt = await run(attempt);
        recover.push(async (next) => {
          assert.deepEqual(await next.runInGame.status(attempt), receipt);
          assert.deepEqual(await next.runInGame.start(attempt), receipt);
        });
        assert.equal(receipt.host, "returned-true");
        assert.equal(shell.counts().hostCalls, ++hostCalls);
        assert.deepEqual(await client.runInGame.start(attempt), receipt);
        assert.equal(shell.counts().hostCalls, hostCalls);
        assert.equal(await readFile(saved, "utf8"), text);
        assert.equal((await check()).result, "matches");
      }
    } finally {
      await daemon.stop();
    }
    // A read-only replacement can settle original requests with no fresh launch capability.
    const replacement = await startDaemon(config);
    try {
      const next = connect(replacement.origin);
      for (const read of recover) await read(next);
      assert.equal(shell.counts().hostCalls, cases.length);
    } finally {
      await replacement.stop();
    }
  } finally {
    peer.close();
    await workspace.cleanup();
  }
}
