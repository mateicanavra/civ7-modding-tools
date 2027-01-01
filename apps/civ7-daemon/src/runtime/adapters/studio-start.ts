import { isDeepStrictEqual } from "node:util";
import type { createSharedController } from "@civ7/controller-link";
import type { OperationsAdapters } from "@civ7/operations/client";
import { STUDIO_RUN_MAP_SCRIPT_PATH, STUDIO_RUN_MOD_ID } from "@civ7/studio-run-workspace";
import { Context, Effect, Fiber, Tracer } from "effect";

import { shellSetup } from "./shell-setup.js";

type Controller = ReturnType<typeof createSharedController>;
type Start = NonNullable<OperationsAdapters["observation"]>;
type Observation = ReturnType<Start["forAttempt"]>;
type Session = Awaited<ReturnType<Observation["prepare"]>>;
type Install = Parameters<Session["hostStart"]>[0];
type Change = Parameters<Controller["shell"]["setupApply"]>[0];

const script = `{${STUDIO_RUN_MOD_ID}}/${STUDIO_RUN_MAP_SCRIPT_PATH}` as const;

// Only read again while the original shell still reports the setter-exit revision.
// No timer owns a continuation that can edit the shell or start a game.
async function afterSettings<Evidence extends { revision: number }>(
  inspect: () => Promise<Evidence | undefined>,
  exitRevision: number
) {
  for (const delay of [0, 50, 100, 200, 400]) {
    if (delay) await new Promise<void>((resolve) => setTimeout(resolve, delay));
    const sample = await inspect();
    if (!sample || sample.revision !== exitRevision) return sample;
  }
}

/** Operations owns admission, verified installation and the durable exposure record. */
export function createStudioStart(controller: () => Controller): Start {
  return {
    forAttempt() {
      // Admission can end before the writer runs. Carry no request scope or cancellation.
      const caller = Fiber.getCurrent()?.context;
      const run =
        caller && Context.getOrUndefined(caller, Tracer.ParentSpan)?.sampled
          ? Effect.runPromiseWith(Context.pick(Tracer.Tracer, Tracer.ParentSpan)(caller))
          : Effect.runPromise;
      return studioAttempt(controller, run);
    },
  };
}

function studioAttempt(controller: () => Controller, run: typeof Effect.runPromise): Observation {
  return {
    async prepare({ launchEnvelope, correlation, desiredScript, playerIds }) {
      const {
        seed,
        gameSeed,
        worldSettings: { mapSize },
      } = launchEnvelope;
      if (desiredScript !== script || mapSize !== "MAPSIZE_STANDARD")
        throw new Error("Unsupported Studio map");
      const setup: Change["setup"] = {
        mapScript: desiredScript,
        mapSize,
        mapSeed: seed,
        gameSeed,
        playerIds: [...playerIds],
      };
      const identity = { ...correlation };
      const { requestId } = identity;
      const { instance, shell } = controller();
      const ping = await run(instance.ping({ requestId, realm: "shell" }));
      if (
        ping.status !== "matched" ||
        ping.value.kind !== "shell" ||
        ping.target.realm !== "shell" ||
        ping.requestId !== requestId
      )
        throw new Error("Studio shell unavailable");
      const target = { ...ping.target };
      const call = { requestId, target, setup };
      const matches = (installation: Install) =>
        installation.deployedModId === STUDIO_RUN_MOD_ID &&
        installation.materialization.mapScript === desiredScript &&
        isDeepStrictEqual(installation.correlation, identity);
      const pinned = (reply: Pick<Change, "requestId" | "target">) =>
        reply.requestId === requestId && isDeepStrictEqual(reply.target, target);
      async function inspect() {
        const read = await run(shell.setupInspect(call));
        if (read.status === "matched" && pinned(read) && read.value.kind === "observed")
          return read.value.evidence;
      }
      const initial = await inspect();
      if (!initial) throw new Error("Studio setup unavailable");

      return {
        ...shellSetup(
          initial,
          matches,
          pinned,
          inspect,
          (expected) => run(shell.setupApply({ ...call, expected })),
          (expected) => run(shell.hostStart({ ...call, expected })),
          (revision) => afterSettings(inspect, revision)
        ),
        // The guarded reply has no raw Maps count. A later shell cannot fill that sample.
        readSetup: async () => null,
        readRuntime: async () => null,
        readFreshLog: async () => null,
      };
    },
  };
}
