/** The browser reaches the ordinary authenticated API. Only the test parent
 * can change the game bindings behind the compiled Controller, over stdin.
 */
import { spyOn } from "bun:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { createLocalClient } from "@civ7/local-api/client";
import { applyGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import {
  prepareStudioRunManifestFile,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
  SWOOPER_PHYSICS_MOD_ID,
} from "@civ7/studio-run-workspace";
import {
  buildSwooperCatalogModFilePlan,
  buildSwooperStudioMapModFilePlan,
} from "@swooper/map-realization";
import { projectSwooperMapConfigCatalog } from "@swooper/swooper-physics/authoring";
import { startDaemon } from "../../server.js";
import * as maps from "../../src/runtime/adapters/map-realization.js";
import * as storage from "../../src/runtime/adapters/operation-records.js";
import { createStudioStart } from "../../src/runtime/adapters/studio-start.js";
import * as targets from "../../src/runtime/adapters/target-ownership.js";
import { appUiPeer } from "./controller-peer.js";
import { checkProgram } from "./installed-script.js";
import { saveWorkspace } from "./shared.js";
import { shellPeer } from "./shell-peer.js";
import { checkStartTraces } from "./start-trace.js";
import { type Batch, receiveTraces } from "./telemetry.js";

const token = process.env.CIV7_LOCAL_API_TOKEN;
assert(token);
const peer = await shellPeer();
let dropped = 0;
// Every command must reuse the current socket until the peer drops a ready reply.
const socket = await appUiPeer(async (command) => {
  assert.equal(socket.connections(), dropped + 1);
  const reply = await peer.command(command);
  if (reply === null) dropped++;
  return reply;
});
const workspace = await saveWorkspace(token, socket);
const { modsDirectory } = workspace.config;
const batches: Batch[] = [];
const receiver = process.argv.includes("--trace-start") ? receiveTraces(batches) : undefined;
const counter = () => ({ admissions: 0, deployments: 0, promotions: 0 });
const totals = counter();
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
    if (
      written &&
      revision === null &&
      record.key.kind === "run-in-game" &&
      JSON.parse(record.content).receipt.status === "running"
    )
      increment(record.key.requestId, "admissions");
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
  const configs = projectSwooperMapConfigCatalog();
  await applyGeneratedFilePlan(buildSwooperCatalogModFilePlan({ configs }), {
    outputRoot: join(modsDirectory, SWOOPER_PHYSICS_MOD_ID),
  });
  const slot = join(modsDirectory, STUDIO_RUN_MOD_ID);
  await applyGeneratedFilePlan(buildSwooperStudioMapModFilePlan(), { outputRoot: slot });
  const { origin, stop } = await startDaemon(
    { ...workspace.config, tracePort: receiver?.port },
    createStudioStart
  );
  try {
    const guest = createLocalClient({ url: origin + "/rpc" });
    await assert.rejects(guest.operations.current({}), { code: "UNAUTHORIZED" });
    assert.equal(socket.connections(), 0);
    const now = Date.now;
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
      if (phase === "arm") {
        assert(
          ["unready", "lost-host", "accepted", "roster-drift", "spare-capacity"].includes(next)
        );
        // A new shell can retain settings. This is not evidence about the previous world.
        await peer.replaceDocument(next === "spare-capacity" ? next : small ? "small" : "retained");
        peer.setRegistered(next !== "unready");
        if (next === "lost-host") peer.loseNextHostReply();
        if (next === "roster-drift") peer.driftBeforeNextHost();
        console.log(JSON.stringify({ phase }));
      } else if (phase === "installed") {
        await assert.rejects(guest.runInGame.start(attempt), { code: "UNAUTHORIZED" });
        // Compare the file on disk to the actual browser POST, not the daemon receipt.
        const { origin: _origin, requestId: id, ...launchEnvelope } = attempt;
        const { reference } = prepareStudioRunManifestFile({ requestId: id, launchEnvelope });
        const code = await readFile(join(slot, STUDIO_RUN_MAP_SCRIPT_PATH), "utf8");
        const receipt = new URL(
          "../../../../packages/swooper-map-realization/dist/program.json",
          import.meta.url
        );
        const { programSha256 } = JSON.parse(await readFile(receipt, "utf8"));
        checkProgram(code, launchEnvelope.canonicalConfig, programSha256, {
          correlation: reference.correlation,
          seed: attempt.seed,
          gameSeed: attempt.gameSeed,
        });
        if (peer.counts(id).hostCalls) {
          const { seed, gameSeed } = attempt;
          const script = "{mod-swooper-studio-run}/maps/studio-run.js";
          assert.deepEqual(peer.hosted(id), {
            server: 7,
            map: { script, mapSize: 10, maxMajorPlayers: 6, mapSeed: seed },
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
        console.log(JSON.stringify({ phase, requestId: id }));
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
    await stop();
    await socket.assertReleased();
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
