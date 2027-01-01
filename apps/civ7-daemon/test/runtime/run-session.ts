/** The browser reaches the built daemon's authenticated API. Only the test parent
 * can change the game bindings behind the compiled Controller, over stdin.
 */
import { spyOn } from "bun:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import { isAbsolute, join, sep } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { createLocalClient } from "@civ7/local-api/client";
import {
  prepareStudioRunManifestFile,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
  SWOOPER_PHYSICS_MOD_ID,
} from "@civ7/studio-run-workspace";
import { maps, startDaemon, storage, targets } from "./built-daemon.js";
import { appUiPeer, gameDocument } from "./controller-peer.js";
import { installDraftController } from "./draft-controller.js";
import { checkProgram } from "./installed-script.js";
import { checkRiverTrialHost, riverTrial } from "./river-trial.js";
import { saveWorkspace } from "./shared.js";
import { shellPeer } from "./shell-peer.js";
import { checkStartTraces } from "./start-trace.js";
import { type Batch, receiveTraces } from "./telemetry.js";

const token = process.env.CIV7_LOCAL_API_TOKEN;
assert(token);
const shared = process.argv.indexOf("--shared-host");
const buildRoot = shared < 0 ? undefined : process.argv[shared + 1];
if (shared >= 0) assert(buildRoot && isAbsolute(buildRoot));
const peer = await shellPeer();
let game: Awaited<ReturnType<typeof gameDocument>> | undefined;
let dropped = 0;
// Every command must reuse the current socket until the peer drops a ready reply.
const socket = await appUiPeer(async (command, tickets) => {
  assert.equal(socket.connections(), dropped + 1);
  if (game) return game.answer(command, tickets);
  const reply = await peer.command(command);
  if (reply === null) dropped++;
  return reply;
});
const workspace = await saveWorkspace(token, socket);
const { modsDirectory } = workspace.config;
const configured = process.argv.includes("--configured");

// The only permitted difference is the script under the installed Controller.
async function stableFiles() {
  const files = new Map<string, string>();
  for (const root of [workspace.catalog, modsDirectory]) {
    for (const name of (await readdir(root, { recursive: true })).sort()) {
      const path = join(root, name);
      if (path === join(modsDirectory, STUDIO_RUN_MOD_ID, STUDIO_RUN_MAP_SCRIPT_PATH)) continue;
      const stat = await lstat(path);
      if (stat.isDirectory()) continue;
      assert(stat.isFile());
      files.set(path, Bun.SHA256.hash(await readFile(path), "hex"));
    }
  }
  return files;
}
const batches: Batch[] = [];
const receiver = process.argv.includes("--trace-start") ? receiveTraces(batches) : undefined;
const counter = () => ({ admissions: 0, deployments: 0, promotions: 0 });
const totals = counter();
const saves: string[] = [];
const deployments: string[] = [];
const history = new Map<
  string,
  { counts: ReturnType<typeof counter>; done: ReturnType<typeof Promise.withResolvers<void>> }
>();
function entry(id: string) {
  let item = history.get(id);
  if (!item) {
    item = { counts: counter(), done: Promise.withResolvers<void>() };
    history.set(id, item);
  }
  return item;
}
function increment(id: string, name: keyof typeof totals) {
  entry(id).counts[name]++;
  totals[name]++;
}

// Observe the ordinary adapters in this process. Only a successful first
// running record counts as an admission. A withdrawn request has none.
const records = storage.createOperationRecords;
spyOn(storage, "createOperationRecords").mockImplementation((directory) => {
  const result = records(directory);
  const write = result.write;
  result.write = async (record, revision) => {
    const written = await write(record, revision);
    if (written && revision === null && JSON.parse(record.content).receipt.status === "running") {
      if (record.key.kind === "run-in-game") increment(record.key.requestId, "admissions");
      if (record.key.kind === "save-deploy") saves.push(record.key.requestId);
    }
    return written;
  };
  return result;
});
const ownership = targets.createTargetOwnership;
spyOn(targets, "createTargetOwnership").mockImplementation((...args) => {
  const result = ownership(...args);
  const acquire = result.tryAcquire;
  result.tryAcquire = async (target, key) => {
    const writer = await acquire(target, key);
    if (!writer.acquired || key.kind !== "run-in-game") return writer;
    const release = writer.release;
    return {
      ...writer,
      async release() {
        await release();
        entry(key.requestId).done.resolve();
      },
    };
  };
  return result;
});
const realize = maps.createMapRealization;
spyOn(maps, "createMapRealization").mockImplementation((options) => {
  const result = realize(options);
  const deploy = result.deployTemporary;
  return {
    ...result,
    async deployStable(revision) {
      deployments.push(revision.configId);
      return result.deployStable(revision);
    },
    deployTemporary(generated, signal, onPromotion) {
      increment(generated.correlation.requestId, "deployments");
      return deploy(generated, signal, () => {
        increment(generated.correlation.requestId, "promotions");
        onPromotion?.();
      });
    },
  };
});
try {
  const slot = await installDraftController(modsDirectory);
  const before = await stableFiles();
  let installedDraft: string | undefined;
  let saved: string | undefined;
  const browser = buildRoot ? pathToFileURL(buildRoot + sep) : undefined;
  const config = {
    ...workspace.config,
    tracePort: receiver?.port,
    ...(configured ? { savedConfigsRoot: await riverTrial(workspace.config.repoRoot) } : {}),
  };
  let daemon = await startDaemon(config, ["--studio"], browser);
  const { origin } = daemon;
  try {
    const guest = createLocalClient({ url: origin + "/rpc" });
    await assert.rejects(guest.operations.current({}), { code: "UNAUTHORIZED" });
    assert.equal(socket.connections(), 0);
    const now = Date.now;
    let spareCapacity = false;
    console.log(JSON.stringify({ origin }));
    for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      const {
        phase,
        requestId,
        scenario: next,
        small,
        waitForSettlement,
        attempt,
      } = JSON.parse(line);
      if (phase === "turn") {
        assert.equal(dropped, 1);
        assert.equal(peer.counts().hostCalls, 1);
        game = await gameDocument(1);
        console.log(JSON.stringify({ phase }));
      } else if (phase === "advance-turn" || phase === "replace-game") {
        assert(game);
        game.advanceTurn();
        if (phase === "replace-game") {
          delete game.seeds.gameSeed;
          await game.replaceDocument();
        }
        console.log(JSON.stringify({ phase }));
      } else if (phase === "leave") {
        assert(game && game.operations.includes("game.autoplayObserve"));
        game.setGameActive(false);
        console.log(JSON.stringify({ phase }));
      } else if (phase === "ordinary" || phase === "restart") {
        const restart = phase === "restart";
        assert.equal(restart, !!browser);
        if (!restart) assert.equal(peer.counts().hostCalls, 2);
        const previous = daemon.serverInstanceId;
        await daemon.stop();
        await socket.assertReleased();
        const port = Number(new URL(origin).port);
        daemon = restart
          ? await startDaemon({ ...config, port, token: randomUUID() }, ["--studio"], browser)
          : await startDaemon({ ...workspace.config, port });
        assert.equal(daemon.origin, origin);
        assert.notEqual(daemon.serverInstanceId, previous);
        console.log(JSON.stringify({ phase }));
      } else if (phase === "arm") {
        if (game) {
          assert.deepEqual(game.calls, []);
          const reads = game.operations.filter(
            (op) => op !== "instance.ping" && op !== "game.autoplayObserve"
          );
          assert.deepEqual(reads, Array(3).fill(["game.turnObserve", "game.mapSummary"]).flat());
          game = undefined;
        }
        assert(
          ["unready", "lost-host", "accepted", "roster-drift", "spare-capacity"].includes(next)
        );
        // A new shell can retain settings. This is not evidence about the previous world.
        await peer.replaceDocument(next === "spare-capacity" ? next : small ? "small" : "retained");
        spareCapacity = next === "spare-capacity";
        peer.setRegistered(next !== "unready");
        if (next === "lost-host") peer.loseNextHostReply();
        if (next === "roster-drift") peer.driftBeforeNextHost();
        console.log(JSON.stringify({ phase }));
      } else if (phase === "installed") {
        assert.deepEqual(await stableFiles(), before);
        await assert.rejects(guest.runInGame.start(attempt), { code: "UNAUTHORIZED" });
        // Compare the file on disk to the actual browser POST, not the daemon receipt.
        const { origin: _origin, requestId: id, ...launchEnvelope } = attempt;
        const { reference } = prepareStudioRunManifestFile({ requestId: id, launchEnvelope });
        const code = await readFile(join(slot, STUDIO_RUN_MAP_SCRIPT_PATH), "utf8");
        if (buildRoot) installedDraft = Bun.SHA256.hash(code, "hex");
        const receipt = new URL(
          "../../../../packages/map-realization/dist/program.json",
          import.meta.url
        );
        const { programSha256, heartlandsProgramSha256 } = JSON.parse(
          await readFile(receipt, "utf8")
        );
        checkProgram(
          code,
          launchEnvelope.canonicalConfig,
          configured ? heartlandsProgramSha256 : programSha256,
          {
            correlation: reference.correlation,
            seed: attempt.seed,
            gameSeed: attempt.gameSeed,
          }
        );
        if (peer.counts(id).hostCalls) {
          const { seed, gameSeed } = attempt;
          const script = "{civ7-controller}/maps/studio-run.js";
          if (configured) {
            checkRiverTrialHost(peer.hosted(id));
          } else {
            assert.deepEqual(peer.hosted(id), {
              server: 7,
              map: { script, mapSize: 10, maxMajorPlayers: spareCapacity ? 8 : 6, mapSeed: seed },
              parameters: {
                Map: script,
                MapSize: "MAPSIZE_STANDARD",
                MapRandomSeed: seed,
                GameRandomSeed: gameSeed,
              },
              gameSeed,
              players: [0, 1, 2, 3, 4, 5],
              human: [0],
              ai: [1, 2, 3, 4, 5],
              hidden: 0,
              slot: 3,
            });
          }
        }
        console.log(JSON.stringify({ phase, requestId: id }));
      } else if (phase === "saved") {
        assert(buildRoot && installedDraft && !saved);
        assert.equal(typeof requestId, "string");
        assert.deepEqual(saves, [requestId]);
        assert.deepEqual(deployments, ["river-trial"]);
        await workspace.verifyInstalled("river-trial");
        const draft = await readFile(join(slot, STUDIO_RUN_MAP_SCRIPT_PATH));
        assert.equal(Bun.SHA256.hash(draft, "hex"), installedDraft);
        saved = requestId;
        console.log(JSON.stringify({ phase, requestId }));
      } else if (phase === "advance") {
        // Move this isolated fixture beyond the recent-history window once.
        assert.equal(Date.now, now);
        const minutes = 31;
        spyOn(Date, "now").mockImplementation(() => now() + minutes * 60_000);
        console.log(JSON.stringify({ phase, minutes }));
      } else {
        assert.equal(phase, "counts");
        assert.equal(typeof requestId, "string");
        const state = entry(requestId);
        if (waitForSettlement === true) await state.done.promise;
        console.log(
          JSON.stringify({
            phase,
            requestId,
            ...state.counts,
            ...peer.counts(requestId),
            totals: { ...totals, ...peer.counts() },
          })
        );
      }
    }
  } finally {
    await daemon.stop();
    await socket.assertReleased();
    const after = await stableFiles();
    if (saved) {
      assert.deepEqual(totals, { admissions: 1, deployments: 1, promotions: 1 });
      assert.equal(peer.counts().hostCalls, 1);
      assert.deepEqual(saves, [saved]);
      assert.deepEqual(deployments, ["river-trial"]);
      // Only the new named release and its source can accompany the original draft.
      assert(after.delete(join(workspace.catalog, "river-trial.config.json")));
      for (const path of after.keys())
        if (path.startsWith(join(modsDirectory, SWOOPER_PHYSICS_MOD_ID) + sep)) after.delete(path);
    }
    assert.deepEqual(after, before);
  }
  if (receiver) {
    assert.equal(dropped, 1);
    checkStartTraces(batches, [token, workspace.config.repoRoot, ...history.keys()]);
  }
} finally {
  await receiver?.stop(true);
  socket.close();
  await workspace.cleanup();
}
