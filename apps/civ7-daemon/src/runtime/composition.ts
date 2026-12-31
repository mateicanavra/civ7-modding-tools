import { randomUUID, timingSafeEqual } from "node:crypto";
import { realpath } from "node:fs/promises";
import { join } from "node:path";
import { createSharedController } from "@civ7/controller-link";
import { makeCiv7Operations } from "@civ7/operations/client";
import { makePlay } from "@civ7/play/client";
import { civ7Tuner } from "@civ7/tuner/runtime";
import { daemonApp } from "../../civ7-daemon.app.js";
import { createHostReads } from "./adapters/host-reads.js";
import { createInstallationCheck, createMapRealization } from "./adapters/map-realization.js";
import { assertNoPriorOperations, createOperationRecords } from "./adapters/operation-records.js";
import type { createStudioStart } from "./adapters/studio-start.js";
import { createTargetOwnership, selectInstallation } from "./adapters/target-ownership.js";
import type { DaemonConfig } from "./config.js";
import { observations } from "./observations.js";

/** The local principal is authenticated here. The service alone admits operations. */
export async function composeDaemon(config: DaemonConfig, studioStart?: typeof createStudioStart) {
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
    const supplied = Buffer.from(request.headers.get("authorization") ?? "");
    return supplied.length === expected.length && timingSafeEqual(expected, supplied)
      ? actor
      : null;
  }
  let controller: ReturnType<typeof createSharedController> | undefined;
  const play = makePlay(civ7Tuner, (tuner) => {
    if (controller) throw new Error("Duplicate managed Controller binding.");
    controller = createSharedController({ execute: tuner.execute });
    return controller;
  });
  function managedController() {
    if (!controller) throw new Error("The managed Controller binding is not ready.");
    return controller;
  }
  const observation = studioStart?.(managedController) ?? null;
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
    async playContext(caller) {
      if (caller !== actor) return null;
      const observed = await watch.observePlayer();
      if (!observed) return null;
      return {
        playerId: observed.playerId,
        target: observed.target,
        permissions: ["read", "autoplay"],
      };
    },
    publish: watch.publish,
    onShutdown(stop) {
      if (drain) throw new Error("Duplicate operation authority.");
      drain = stop;
    },
  });
  const app = daemonApp({
    operations,
    authenticate,
    reads: createHostReads({ ...config, repoRoot }),
    events: watch.events,
    live: watch.live,
  });
  return {
    app,
    serverInstanceId: identity.serverInstanceId,
    async close() {
      shutdown.abort();
      await drain?.();
    },
  };
}
