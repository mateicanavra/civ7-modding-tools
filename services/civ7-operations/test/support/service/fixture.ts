import { type Controller, createClient } from "@civ7/play/client";
import {
  canonicalValueDigest,
  prepareStudioRunManifestFile,
  STUDIO_RUN_MAP_ROW_ID,
  STUDIO_RUN_MAP_SCRIPT_PATH,
  STUDIO_RUN_MOD_ID,
} from "@civ7/studio-run-workspace";
import { createEffectClient } from "@orpc/effect";
import { Context, Effect } from "effect";
import {
  type Client,
  createClient as createOperationsClient,
  type OperationsAdapters,
} from "../../../src/client.js";
import type { Context as OperationsContext } from "../../../src/service/base.js";
import { Operations } from "../../../src/service/model/policy/index.js";
import type {
  GeneratedRun,
  InstalledRun,
  MapRealization,
  OperationKey,
  StoredOperation,
} from "../../../src/service/model/ports/index.js";

type SaveInput = Parameters<Client["saveDeploy"]["start"]>[0];
type RunInput = Parameters<Client["runInGame"]["start"]>[0];

export const config = {
  id: "studio-current",
  name: "Current",
  description: "Authored map",
  recipe: "standard",
  sortIndex: 1,
  latitudeBounds: { topLatitude: 80, bottomLatitude: -80 },
  config: { water: 0.42 },
};
export const save: Extract<SaveInput, { intent: "current" }> = {
  requestId: "save-1",
  origin: { serverInstanceId: "server", serverStartedAt: "boot" },
  intent: "current",
  startingCopy: { digest: canonicalValueDigest(config), mustExist: true },
  canonicalConfig: config,
};
export const run: RunInput = {
  requestId: crypto.randomUUID(),
  origin: { ...save.origin },
  canonicalConfig: config,
  seed: 43,
  gameSeed: 47,
  worldSettings: { mapSize: "MAPSIZE_STANDARD", playerCount: 6 },
  setupConfig: { gameOptions: {}, mapOptions: {}, playerOptions: [{ playerId: 0, options: {} }] },
};

export function barrier() {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, wait };
}
export async function until<T>(read: () => Promise<T>, ready: (value: T) => boolean) {
  for (let i = 0; i < 100; i++) {
    const value = await read();
    if (ready(value)) return value;
    await Bun.sleep(1);
  }
  throw new Error("Operation did not settle");
}

export const scriptDigest = "c".repeat(64);

function installation(generated: GeneratedRun): InstalledRun {
  const {
    requestId,
    canonicalConfigDigest,
    launchEnvelopeDigest,
    generationManifestDigest,
    runArtifactId,
  } = generated.correlation;
  const script = {
    path: "generated-mod/" + STUDIO_RUN_MAP_SCRIPT_PATH,
    sha256: scriptDigest,
    sizeBytes: 4,
    mtimeMs: 0,
    mtimeIso: "epoch",
  };
  const content = {
    path: "generated-mod/" + STUDIO_RUN_MAP_SCRIPT_PATH,
    markers: [
      { id: "run-request-id", marker: requestId, present: true },
      { id: "run-canonical-config-digest", marker: canonicalConfigDigest, present: true },
      { id: "run-launch-envelope-digest", marker: launchEnvelopeDigest, present: true },
    ],
  };
  const installedPath = "Mods/" + STUDIO_RUN_MOD_ID + "/" + STUDIO_RUN_MAP_SCRIPT_PATH;
  return {
    correlation: generated.correlation,
    deployedModId: STUDIO_RUN_MOD_ID,
    deployedModDigest: generated.generatedModDigest,
    materialization: {
      canonicalConfigDigest,
      launchEnvelopeDigest,
      generationManifestDigest,
      runArtifactId,
      mapScript: "{" + STUDIO_RUN_MOD_ID + "}/" + STUDIO_RUN_MAP_SCRIPT_PATH,
      mapRowId: STUDIO_RUN_MAP_ROW_ID,
      generatedModRoot: "generated-mod",
      generatedModDigest: generated.generatedModDigest,
      generatedModFileCount: 1,
      localModScript: script,
      deployedModScript: { ...script, path: installedPath },
      localModScriptContent: content,
      deployedModScriptContent: { ...content, path: installedPath },
    },
  };
}

type FixtureGame = {
  readonly [K in "turnObserve" | "turnSend" | "autoplayObserve" | "autoplayStart"]: NonNullable<
    Controller["game"][K]
  >;
};

export function offlineHost(onShutdown: NonNullable<OperationsAdapters["onShutdown"]>) {
  const disk = new Map<string, StoredOperation>();
  const id = (key: OperationKey) => key.kind + "/" + key.requestId;
  const calls: string[] = [];
  let busy = false;
  const realization: MapRealization = {
    async prepareSource(input) {
      calls.push("prepare");
      return {
        recipe: input.canonicalConfig.recipe,
        configId: input.canonicalConfig.id,
        sourceSha256: "source",
        async write() {
          calls.push("write");
          return "written";
        },
        async rollback() {
          calls.push("rollback");
          return { restored: true };
        },
      };
    },
    async deployStable() {
      calls.push("stable");
      return { deployed: true };
    },
    async checkDraftRegistration() {
      return "ready";
    },
    async writeManifest(input) {
      calls.push("manifest");
      const { reference } = prepareStudioRunManifestFile(input);
      return { ...reference, path: "manifest" };
    },
    async generate(manifest) {
      calls.push("generate");
      return {
        correlation: manifest.correlation,
        generatedModDigest: scriptDigest,
        generatedModRoot: "generated-mod",
        generatedModFileCount: 1,
        async cleanup() {
          calls.push("cleanup");
        },
      };
    },
    async deployTemporary(generated, signal, onPromotion) {
      signal.throwIfAborted();
      calls.push("temporary");
      onPromotion?.();
      return installation(generated);
    },
  };
  type Observer = NonNullable<OperationsAdapters["observation"]>;
  const host: OperationsAdapters & { observation: Observer & ReturnType<Observer["forAttempt"]> } =
    {
      identity: { serverInstanceId: "server", serverStartedAt: "boot" },
      target: { game: "game", installation: "mods", source: "repo-a" },
      allowedActors: [{ actor: "editor", playPermissions: ["read", "autoplay", "restart"] }],
      supportsDraft: () => true,
      checkInstallation: null,
      onShutdown,
      ownership: {
        async tryAcquire(_target, key) {
          calls.push("acquire");
          if (busy) return { acquired: false };
          busy = true;
          return {
            acquired: true,
            tryBindInstallation:
              key.kind === "autoplay" ||
              key.kind === "exit" ||
              key.kind === "restart" ||
              key.kind === "begin" ||
              key.kind === "returnToMenu"
                ? null
                : () => ({
                    realization: { ...realization },
                    async release() {},
                  }),
            async release() {
              calls.push("release");
              busy = false;
            },
          };
        },
      },
      records: {
        async read(key) {
          return disk.get(id(key)) ?? null;
        },
        async list() {
          return [...disk.values()];
        },
        async write(record, revision) {
          const name = id(record.key);
          if ((disk.get(name)?.revision ?? null) !== revision) return false;
          disk.set(name, record);
          return true;
        },
        async remove(key, revision) {
          if (disk.get(id(key))?.revision !== revision) return false;
          return disk.delete(id(key));
        },
      },
      observation: {
        forAttempt() {
          return this;
        },
        async prepare({ correlation, desiredScript }) {
          const { requestId, canonicalConfigDigest, launchEnvelopeDigest } = correlation;
          return {
            async hostStart() {
              calls.push("launch");
              return "returned-true";
            },
            async readSetup() {
              return {
                mapScript: desiredScript,
                playerCount: 6,
                mapSize: "MAPSIZE_STANDARD",
                mapSeed: 43,
                gameSeed: 47,
                rowCount: 4,
                matchingRowCount: 1,
              };
            },
            async readRuntime() {
              return {
                seed: 43,
                width: 8,
                height: 4,
                plotCount: 32,
                turn: 1,
                gameHash: 42,
                sourceSnapshotId: "game",
                snapshotHash: "snapshot",
              };
            },
            async readFreshLog() {
              return {
                requestId,
                canonicalConfigDigest,
                launchEnvelopeDigest,
                seed: 43,
                dimensions: { width: 8, height: 4 },
                evidencePayload: {
                  ...correlation,
                  seed: 43,
                  dimensions: { width: 8, height: 4 },
                },
                completionPayload: {
                  ...correlation,
                  seed: 43,
                  dimensions: { width: 8, height: 4 },
                },
                matched: [
                  "[mapgen-evidence]",
                  requestId,
                  canonicalConfigDigest,
                  launchEnvelopeDigest,
                  "[mapgen-complete]",
                ],
              };
            },
          };
        },
      },
      async observePlayer() {
        calls.push("play");
        return {
          target: { realm: "game", boot: "instance", epoch: 1 },
          playerId: 0,
        };
      },
      publish() {
        calls.push("event");
      },
    };
  const game: FixtureGame = {
    turnObserve: () => {
      throw new Error("Unexpected turn read");
    },
    turnSend: () => {
      throw new Error("Unexpected turn send");
    },
    autoplayObserve: (call) =>
      Effect.succeed({
        status: "matched",
        ...call,
        value: {
          kind: "observed",
          evidence: {
            turn: 1,
            playerId: 0,
            isActive: false,
            isPaused: false,
            isPausedOrPending: false,
            turns: 1,
            returnAsPlayer: 0,
            observeAsPlayer: 0,
          },
        },
      }),
    autoplayStart: () => {
      calls.push("activate");
      return Effect.succeed({ status: "indeterminate" });
    },
  };
  return { host, realization, calls, game, disk };
}

export function fixture() {
  let drain!: () => Promise<void>;
  const { host, realization, calls, game, disk } = offlineHost((stop) => {
    drain = stop;
  });
  const play: OperationsContext["deps"]["play"] = {
    kind: "service.client.construction-bound",
    serviceId: "civ7-play",
    withInvocation: ({ invocation }) =>
      createEffectClient(createClient({ deps: { controller: { game } }, invocation })),
  };
  function boot(adapters: OperationsAdapters = host) {
    const operations = new Operations(adapters);
    return (actor = "editor") =>
      createOperationsClient({
        context: {
          deps: { play, operations },
          provided: {},
          scope: undefined,
          config: undefined,
          invocation: { actor },
          "effect/context": Context.empty(),
        },
      });
  }
  const connect = boot();
  return {
    host,
    realization,
    calls,
    game,
    play,
    disk,
    boot,
    connect,
    client: connect(),
    shutdown: drain,
  };
}
