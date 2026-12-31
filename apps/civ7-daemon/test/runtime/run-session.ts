/** The browser reaches the ordinary authenticated API. Only the test parent
 * can change the game bindings behind the compiled Controller, over stdin.
 */
import { spyOn } from "bun:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { makeCiv7Operations } from "@civ7/operations/client";
import { type Controller, makePlay } from "@civ7/play/client";
import { applyGeneratedFilePlan } from "@civ7/plugin-files/generated-file-plan";
import {
  prepareStudioRunManifestFile,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
  SWOOPER_PHYSICS_MOD_ID,
  studioRunMapScriptHeader,
} from "@civ7/studio-run-workspace";
import { defineEntrypoint, defineProcessCatalog, startApp } from "@habitat-ai/sdk/app";
import { createElysiaHarness } from "@habitat-ai/sdk/runtime/harnesses/elysia";
import { defineRuntimeProfile, providerSelection } from "@habitat-ai/sdk/runtime/profiles";
import { defineRuntimeProvider } from "@habitat-ai/sdk/runtime/providers";
import { providerFx } from "@habitat-ai/sdk/runtime/providers/effect";
import { defineRuntimeResource } from "@habitat-ai/sdk/runtime/resources";
import {
  buildSwooperCatalogModFilePlan,
  buildSwooperStudioMapModFilePlan,
} from "@swooper/map-realization";
import { projectSwooperMapConfigCatalog } from "@swooper/swooper-physics/authoring";
import { Effect } from "effect";
import { daemonApp } from "../../civ7-daemon.app.js";
import { createHostReads } from "../../src/runtime/adapters/host-reads.js";
import { createMapRealization } from "../../src/runtime/adapters/map-realization.js";
import { createOperationRecords } from "../../src/runtime/adapters/operation-records.js";
import { createStudioStart } from "../../src/runtime/adapters/studio-start.js";
import {
  createTargetOwnership,
  selectInstallation,
} from "../../src/runtime/adapters/target-ownership.js";
import { observations } from "../../src/runtime/observations.js";
import { saveWorkspace } from "./shared.js";
import { shellPeer } from "./shell-peer.js";

const token = process.env.CIV7_LOCAL_API_TOKEN;
assert(token);
const peer = await shellPeer();
const workspace = await saveWorkspace(token);
const { repoRoot, modsDirectory, coordinationRoot } = workspace.config;
const shutdown = new AbortController();
const identity = { serverInstanceId: randomUUID(), serverStartedAt: new Date().toISOString() };
function unexpected(): never {
  throw new Error("No game transport in the Run fixture.");
}
const watch = observations(identity, unexpected, shutdown.signal);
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

const records = createOperationRecords(join(coordinationRoot, "operations"));
const mods = selectInstallation(modsDirectory);
assert(mods);
const claims = createTargetOwnership(coordinationRoot, mods, (installation) => {
  const files = createMapRealization({
    repoRoot,
    workspaceRoot: join(repoRoot, "requests"),
    installation,
  });
  return {
    ...files,
    deployTemporary(generated, signal, onPromotion) {
      increment(generated.correlation.requestId, "deployments");
      return files.deployTemporary(generated, signal, () => {
        increment(generated.correlation.requestId, "promotions");
        onPromotion?.();
      });
    },
  };
});

const resource = defineRuntimeResource<"offline-game", Controller>({
  id: "offline-game",
  title: "Offline game",
  purpose: "Exercise Run with an isolated shell.",
});
const provider = defineRuntimeProvider({
  id: "fixture",
  title: "Fixture",
  provides: resource,
  requires: [],
  build: () =>
    providerFx.acquireRelease({
      acquire: Effect.succeed({ game: { turnObserve: unexpected, autoplayObserve: unexpected } }),
      release: () => Effect.void,
    }),
});
let drain: (() => Promise<void>) | undefined;
const actor = "local-operator";
const operations = makeCiv7Operations(
  makePlay(resource, (ready) => ready),
  {
    identity,
    allowedActors: [actor],
    target: { game: "fixture", source: repoRoot, installation: mods.path },
    onShutdown(stop) {
      drain = stop;
    },
    records: {
      ...records,
      async write(record, revision) {
        const written = await records.write(record, revision);
        // Withdrawal inserts a terminal record without admitting a Start.
        if (
          written &&
          revision === null &&
          record.key.kind === "run-in-game" &&
          JSON.parse(record.content).receipt.status === "running"
        )
          increment(record.key.requestId, "admissions");
        return written;
      },
    },
    ownership: {
      async tryAcquire(target, key) {
        const writer = await claims.tryAcquire(target, key);
        if (!writer.acquired || key.kind !== "run-in-game") return writer;
        return {
          ...writer,
          async release() {
            await writer.release();
            entry(key.requestId).done.resolve();
          },
        };
      },
    },
    observation: createStudioStart(() => peer.controller),
    checkInstallation: null,
    async playContext() {
      return null;
    },
    publish: watch.publish,
  }
);
const app = daemonApp({
  operations,
  reads: createHostReads({ repoRoot }),
  events: watch.events,
  live: watch.live,
  authenticate(request) {
    return request.method === "POST" && request.headers.get("authorization") === "Bearer " + token
      ? actor
      : null;
  },
});
const harness = "fixture";
const { main } = defineProcessCatalog({ main: { id: "main", roles: ["server"], harness } });
const profile = defineRuntimeProfile({
  id: "local",
  providers: [providerSelection({ resource, provider })],
  harnesses: [harness],
});
const entrypoint = defineEntrypoint({
  id: "local",
  app,
  profile,
  process: main,
  identity: {
    app: app.id,
    process: main.id,
    entrypoint: "local",
    deployment: "local",
    source: "fixture",
  },
});
let origin = "";
try {
  const configs = projectSwooperMapConfigCatalog();
  await applyGeneratedFilePlan(buildSwooperCatalogModFilePlan({ configs }), {
    outputRoot: join(modsDirectory, SWOOPER_PHYSICS_MOD_ID),
  });
  const slot = join(modsDirectory, STUDIO_RUN_MOD_ID);
  await applyGeneratedFilePlan(buildSwooperStudioMapModFilePlan(), { outputRoot: slot });
  const runtime = await startApp(entrypoint, {
    sources: { appRoot: repoRoot },
    integrations: [
      {
        surface: "server/internal",
        harness: createElysiaHarness({
          id: harness,
          hostname: "127.0.0.1",
          port: 0,
          onListening(listener) {
            origin = listener.origin;
          },
        }),
      },
    ],
    finalization: { policy: "waitForNativeStop", deadlineMs: 5000 },
  });
  try {
    assert(origin);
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
        // Compare the file on disk to the actual browser POST, not the daemon receipt.
        const { origin: _origin, requestId: id, ...launchEnvelope } = attempt;
        const { reference } = prepareStudioRunManifestFile({ requestId: id, launchEnvelope });
        const code = await readFile(join(slot, STUDIO_RUN_MAP_SCRIPT_PATH), "utf8");
        assert(code.startsWith(studioRunMapScriptHeader(reference.generationManifestDigest)));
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
    shutdown.abort();
    await drain?.();
    await runtime.stop();
  }
} finally {
  await workspace.cleanup();
}
