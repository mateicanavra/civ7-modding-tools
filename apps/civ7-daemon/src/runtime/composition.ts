import { randomUUID, timingSafeEqual } from "node:crypto";
import { realpath } from "node:fs/promises";
import { join } from "node:path";
import { createSharedController } from "@civ7/controller-link";
import { makeCiv7Operations } from "@civ7/operations/client";
import { makePlay, makePlayReader } from "@civ7/play/client";
import type { Civ7Tuner } from "@civ7/tuner";
import { civ7Tuner } from "@civ7/tuner/runtime";
import { daemonApp } from "../../civ7-daemon.app.js";
import { createHostReads } from "./adapters/host-reads.js";
import { createInstalledStart } from "./adapters/installed-start.js";
import {
  createInstallationCheck,
  createMapRealization,
  supportsDraft,
} from "./adapters/map-realization.js";
import { assertNoPriorOperations, createOperationRecords } from "./adapters/operation-records.js";
import type { createStudioStart } from "./adapters/studio-start.js";
import { createTargetOwnership, selectInstallation } from "./adapters/target-ownership.js";
import type { DaemonConfig } from "./config.js";
import { lifecycleParticipant, observations } from "./observations.js";

/** The local principal is authenticated here. The service alone admits operations. */
export async function composeDaemon(
  config: DaemonConfig,
  studioStart?: typeof createStudioStart,
  editorOrigin?: () => string
) {
  const repoRoot = await realpath(config.repoRoot);
  const mods = selectInstallation(config.modsDirectory);
  if (studioStart && !mods)
    throw new Error("--studio requires CIV7_MODS_DIR to point to an accessible Mods directory.");
  const workspaceRoot = join(repoRoot, ".mapgen-studio", "run-in-game");
  await assertNoPriorOperations(workspaceRoot);
  const shutdown = new AbortController();
  const identity = { serverInstanceId: randomUUID(), serverStartedAt: new Date().toISOString() };
  const expected = Buffer.from("Bearer " + config.token);
  const actor = "local-operator";
  function authenticate(request: Request) {
    if (shutdown.signal.aborted || request.method !== "POST") return null;
    // An editor request must come from this listener. CLI calls use only the private bearer.
    if (editorOrigin && request.headers.has("origin")) {
      return request.headers.get("origin") === editorOrigin() &&
        !request.headers.has("authorization")
        ? actor
        : null;
    }
    const supplied = Buffer.from(request.headers.get("authorization") ?? "");
    return supplied.length === expected.length && timingSafeEqual(expected, supplied)
      ? actor
      : null;
  }
  let binding:
    | { tuner: Civ7Tuner; controller: ReturnType<typeof createSharedController> }
    | undefined;
  function projectController(tuner: Civ7Tuner) {
    if (!binding)
      binding = { tuner, controller: createSharedController({ execute: tuner.execute }) };
    if (binding.tuner !== tuner) throw new Error("Duplicate managed Tuner binding.");
    return binding.controller;
  }
  const play = makePlay(civ7Tuner, projectController);
  const reader = makePlayReader(civ7Tuner, projectController);
  function managedController() {
    if (!binding) throw new Error("The managed Controller binding is not ready.");
    return binding.controller;
  }
  const reads = createHostReads({ ...config, repoRoot });
  const observation = studioStart?.(managedController, reads.savedConfigs) ?? null;
  const watch = observations(
    observation ? { ...identity, studioStart: true } : identity,
    managedController,
    shutdown.signal
  );
  let drain: (() => Promise<void>) | undefined;
  const operations = makeCiv7Operations(play, {
    identity,
    target: {
      game: "127.0.0.1:" + config.tunerPort,
      ...(mods ? { installation: mods.path } : {}),
      source: repoRoot,
    },
    allowedActors: [actor],
    supportsDraft,
    checkInstallation: createInstallationCheck(repoRoot, mods),
    ownership: createTargetOwnership(config.coordinationRoot, mods, (installation) =>
      createMapRealization({
        repoRoot,
        workspaceRoot,
        installation,
      })
    ),
    records: createOperationRecords(join(config.coordinationRoot, "operations")),
    observation,
    ...(mods ? { installedStart: createInstalledStart(managedController, mods) } : {}),
    async playContext(caller, action) {
      if (caller !== actor) return null;
      if (action) {
        const participant = await lifecycleParticipant(
          managedController(),
          action.requestId,
          action.action
        );
        return participant && { ...participant, permissions: ["read", action.action] };
      }
      const observed = await watch.observePlayer();
      if (!observed) return null;
      return {
        playerId: observed.playerId,
        target: observed.target,
        permissions: ["read", "autoplay", "restart"],
      };
    },
    publish: watch.publish,
    onShutdown(stop) {
      if (drain) throw new Error("Duplicate operation authority.");
      drain = stop;
    },
  });
  const bindings = daemonApp(
    {
      operations,
      reader,
      identifyReader: watch.identifyReader,
      authenticate,
      reads,
      events: watch.events,
      live: watch.live,
    },
    !!editorOrigin
  );
  return {
    ...bindings,
    serverInstanceId: identity.serverInstanceId,
    async close() {
      shutdown.abort();
      await drain?.();
    },
  };
}
