import { isDeepStrictEqual } from "node:util";
import type { createSharedController } from "@civ7/controller-link";
import type { OperationsAdapters } from "@civ7/operations/client";
import { STUDIO_RUN_MAP_SCRIPT_PATH, STUDIO_RUN_MOD_ID } from "@civ7/studio-run-workspace";
import { Context, Effect, Fiber, Tracer } from "effect";

type Controller = ReturnType<typeof createSharedController>;
type Start = NonNullable<OperationsAdapters["observation"]>;
type Observation = ReturnType<Start["forAttempt"]>;
type Session = Awaited<ReturnType<Observation["prepare"]>>;
type Install = Parameters<Session["hostStart"]>[0];
type Change = Parameters<Controller["shell"]["setupApply"]>[0];
type Evidence = Change["expected"];

const script = `{${STUDIO_RUN_MOD_ID}}/${STUDIO_RUN_MAP_SCRIPT_PATH}` as const;

// Only read again while the original shell still reports the setter-exit revision.
// No timer owns a continuation that can edit the shell or start a game.
async function afterSettings(inspect: () => Promise<Evidence | undefined>, exitRevision: number) {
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

      // Consume each permission before the first await. Nothing in apply can invoke hostStart.
      let pending = initial.step === "ready" ? undefined : initial;
      let ready = initial.step === "ready" ? initial : undefined;
      const apply: NonNullable<Session["apply"]> = async (installation) => {
        const before = pending;
        pending = undefined;
        if (!before || !matches(installation)) return { setupWrites: "none", ready: false };
        let expected: Evidence = before;
        let writes: "possible" | "observed" = "possible";
        try {
          for (const step of ["settings", "human"] as const) {
            if (expected.step !== step) continue;
            const result = await run(shell.setupApply({ ...call, expected }));
            if (result.status !== "matched") {
              if (result.status === "indeterminate") return { setupWrites: writes, ready: false };
              return { setupWrites: writes === "observed" ? "observed" : "none", ready: false };
            }
            if (!pinned(result)) return { setupWrites: writes, ready: false };
            const { value } = result;
            if (value.kind === "partial")
              return {
                setupWrites: writes === "observed" ? "observed" : value.setupWrites,
                ready: false,
              };
            if (value.kind !== "applied")
              return { setupWrites: writes === "observed" ? "observed" : "none", ready: false };
            writes = "observed";
            const fresh: Evidence | undefined =
              step === "settings" ? await afterSettings(inspect, value.revision) : await inspect();
            if (
              !fresh ||
              fresh.step === "settings" ||
              (step === "human" && fresh.step !== "ready") ||
              (step === "settings" && fresh.human !== expected.human)
            )
              return { setupWrites: writes, ready: false };
            expected = fresh;
          }
          if (expected.step !== "ready") return { setupWrites: writes, ready: false };
          ready = expected;
          return { setupWrites: "observed", ready: true };
        } catch {
          return { setupWrites: writes, ready: false };
        }
      };
      return {
        ...(pending ? { apply } : {}),
        async hostStart(installation) {
          const expected = ready;
          ready = undefined;
          if (!expected || !matches(installation)) return "withheld";
          try {
            const result = await run(shell.hostStart({ ...call, expected }));
            if (result.status !== "matched")
              return result.status === "indeterminate" ? "unknown" : "withheld";
            if (!pinned(result) || result.value.kind === "unknown") return "unknown";
            if (result.value.kind !== "returned") return "withheld";
            return result.value.accepted ? "returned-true" : "returned-false";
          } catch {
            return "unknown";
          }
        },
        // The guarded reply has no raw Maps count. A later shell cannot fill that sample.
        readSetup: async () => null,
        readRuntime: async () => null,
        readFreshLog: async () => null,
      };
    },
  };
}
