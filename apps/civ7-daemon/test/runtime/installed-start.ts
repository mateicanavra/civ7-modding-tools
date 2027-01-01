import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createLocalClient } from "@civ7/local-api/client";
import { tryAcquireInstallation } from "@civ7/plugin-mods";
import { startDaemon } from "./built-daemon.js";
import { invokeCli } from "./cli.js";
import { appUiPeer } from "./controller-peer.js";
import { saveWorkspace } from "./shared.js";
import { shellPeer } from "./shell-peer.js";

const modId = "swooper-maps";
const siblingScript = "{swooper-maps}/maps/other.js";
const mapScript = "{swooper-maps}/maps/river-trial.js";
const setup = {
  modId,
  mapId: "river-trial",
  mapSize: "MAPSIZE_STANDARD",
  mapSeed: -1486618096,
  gameSeed: 2147483647,
};

async function register(mods: string) {
  const root = join(mods, "renamed-directory");
  await mkdir(join(root, "maps"), { recursive: true });
  await writeFile(
    join(root, "definition.modinfo"),
    `<Mod id="${modId}" version="1"><ActionGroups>
 <ActionGroup scope="shell"><Actions><UpdateDatabase><Item>choices.xml</Item></UpdateDatabase></Actions></ActionGroup>
 <ActionGroup scope="game"><Actions><ImportFiles><Item>maps/other.js</Item><Item>maps/river-trial.js</Item></ImportFiles></Actions></ActionGroup>
 </ActionGroups></Mod>`
  );
  await writeFile(
    join(root, "choices.xml"),
    `<Database><Maps><Row File="${siblingScript}"/><Row File="${mapScript}"/></Maps></Database>`
  );
  await writeFile(join(root, "maps/other.js"), "export const other=1;");
  const script = join(root, "maps/river-trial.js");
  await writeFile(script, "export const revision=1;");
  return script;
}

export async function qualifyInstalledStart() {
  const shell = await shellPeer({ modId, scripts: [siblingScript, mapScript] });
  await shell.replaceDocument("small");
  const peer = await appUiPeer(shell.command);
  const { config, connect, cleanup } = await saveWorkspace(undefined, peer);
  try {
    const file = await register(config.modsDirectory);
    const first = await startDaemon(config);
    const client = connect(first.origin);
    const prepare = async () => {
      const input = await client.start.prepare({ ...setup, requestId: randomUUID() });
      assert(input && "action" in input);
      return input;
    };
    const lost = await (async () => {
      const guest = createLocalClient({ url: first.origin + "/rpc" });
      const draft = { ...setup, requestId: randomUUID() };
      await assert.rejects(guest.start.prepare(draft), { code: "UNAUTHORIZED" });
      for (const change of [
        { mapId: "../river-trial" },
        { mapId: "maps/river-trial.js" },
        { mapSeed: -2147483649 },
        { gameSeed: 2147483648 },
        { mapScript },
        { modId: "MOD-SWOOPER-STUDIO-RUN" },
        { modId: "CiV7-CoNtRoLlEr" },
        { modId: "../other" },
      ])
        await assert.rejects(client.start.prepare({ ...draft, ...change }), {
          code: "BAD_REQUEST",
        });
      assert.equal(await client.start.prepare({ ...draft, modId: "missing" }), null);
      const flags = [
        "start",
        "--mod-id",
        modId,
        "--size",
        setup.mapSize,
        "--map-seed=" + setup.mapSeed,
        "--game-seed",
        String(setup.gameSeed),
      ];
      const ambiguous = await invokeCli(config, first.origin, flags, 1);
      assert.equal(ambiguous.result.status, "unavailable");
      assert.equal(await client.start.prepare({ ...draft, mapId: "absent" }), null);
      const alternate = await client.start.prepare({ ...draft, mapId: "other" });
      assert(alternate && "action" in alternate);
      assert.equal(alternate.expectedTarget.mapScript, siblingScript);
      const prepared = await invokeCli(
        config,
        first.origin,
        [...flags, "--map-id", setup.mapId],
        0
      );
      assert.equal(prepared.result.request.mapId, setup.mapId);
      assert.equal(prepared.result.request.expectedTarget.mapScript, mapScript);
      assert.equal(alternate.inventoryDigest, prepared.result.request.inventoryDigest);
      const wrong = { ...prepared.result.request, mapId: "other" };
      assert.equal((await client.start.send(wrong)).reason, "installation-changed");
      const switched = await prepare();
      const wrongTarget = { ...switched.expectedTarget, mapScript: siblingScript };
      assert.equal(
        (await client.start.send({ ...switched, expectedTarget: wrongTarget })).reason,
        "installation-changed"
      );
      const changed = await prepare();
      await assert.rejects(guest.start.send(changed), { code: "UNAUTHORIZED" });
      await assert.rejects(client.start.send({ ...changed, ...{ mapScript } }), {
        code: "BAD_REQUEST",
      });
      const owner = tryAcquireInstallation(config.modsDirectory);
      assert(owner);
      try {
        assert.equal(await client.start.prepare(draft), null);
        assert.equal((await client.start.send(changed)).reason, "installation-busy");
      } finally {
        owner.release();
      }
      await writeFile(join(dirname(file), "other.js"), "export const other=2;");
      assert.equal((await client.start.send(changed)).reason, "installation-changed");
      const revised = await prepare();
      await writeFile(file, "export const revision=2;");
      assert.equal((await client.start.send(revised)).reason, "installation-changed");
      const stale = await prepare();
      await shell.replaceDocument("small");
      assert.equal((await client.start.send(stale)).host, "withheld");
      assert.deepEqual(shell.counts(), { setupCalls: 0, hostCalls: 0 });
      const drift = await prepare();
      shell.driftBeforeNextHost();
      assert.deepEqual(await client.start.send(drift), {
        requestId: drift.requestId,
        mapScript,
        setupWrites: "observed",
        host: "withheld",
        reason: "host-withheld",
      });
      assert.equal(shell.counts().hostCalls, 0);
      await shell.replaceDocument("small");
      const partial = await prepare();
      shell.loseNextSetupReply();
      const stopped = await client.start.send(partial);
      assert.equal(stopped.setupWrites, "possible");
      assert.equal(stopped.host, "withheld");
      assert.equal(shell.counts().hostCalls, 0);
      await shell.replaceDocument("small");
      const input = await prepare();
      shell.loseNextHostReply();
      const result = await client.start.send(input);
      assert.deepEqual(result, {
        requestId: input.requestId,
        mapScript,
        host: "unknown",
        setupWrites: "observed",
        reason: "host-unverified",
      });
      assert.deepEqual(shell.hosted(input.requestId), {
        server: 7,
        map: { script: mapScript, mapSize: 10, maxMajorPlayers: 8, mapSeed: setup.mapSeed },
        parameters: {
          Map: mapScript,
          MapSize: setup.mapSize,
          MapRandomSeed: setup.mapSeed,
          GameRandomSeed: setup.gameSeed,
        },
        gameSeed: setup.gameSeed,
        players: [0, 1, 2, 3, 4, 5, 6, 7],
        human: [0],
        ai: [1, 2, 3, 4, 5, 6, 7],
        hidden: 0,
        slot: 3,
      });
      return { input, result };
    })().finally(first.stop);
    await peer.assertReleased();
    const before = peer.connections();
    const replacement = await startDaemon(config);
    try {
      const next = connect(replacement.origin);
      assert.deepEqual(await next.start.receipt(lost.input), lost.result);
      assert.deepEqual(await next.start.send(lost.input), lost.result);
      const sibling = {
        ...lost.input,
        mapId: "other",
        expectedTarget: { ...lost.input.expectedTarget, mapScript: siblingScript },
      };
      assert.equal(await next.start.receipt(sibling), null);
      assert.equal((await next.start.send(sibling)).reason, "request-conflict");
      const changed = { ...lost.input, mapSeed: 0 };
      assert.equal(await next.start.receipt(changed), null);
      assert.equal((await next.start.send(changed)).reason, "request-conflict");
      assert.equal(peer.connections(), before);
      assert.equal(shell.counts().hostCalls, 1);
      assert.equal(await readFile(file, "utf8"), "export const revision=2;");
    } finally {
      await replacement.stop();
    }
  } finally {
    peer.close();
    await cleanup();
  }
}
