import { isDeepStrictEqual } from "node:util";
import type { createSharedController } from "@civ7/controller-link";
import type { OperationsAdapters } from "@civ7/operations/client";
import { STUDIO_RUN_MAP_SCRIPT_PATH, STUDIO_RUN_MOD_ID } from "@civ7/studio-run-workspace";
import { setupConfig } from "@civ7/studio-run-workspace/launch-envelope";
import type { Effect } from "effect";
import { Check } from "typebox/value";
import { controllerRunner } from "./controller-runner.js";
import type { createHostReads } from "./host-reads.js";
import { shellSetup } from "./shell-setup.js";

type Controller = ReturnType<typeof createSharedController>;
type Start = NonNullable<OperationsAdapters["observation"]>;
type Observation = ReturnType<Start["forAttempt"]>;
type Session = Awaited<ReturnType<Observation["prepare"]>>;
type Install = Parameters<Session["hostStart"]>[0];
type Change = Parameters<Controller["shell"]["setupApply"]>[0];

const script = `{${STUDIO_RUN_MOD_ID}}/${STUDIO_RUN_MAP_SCRIPT_PATH}` as const;

type SavedConfigs = ReturnType<typeof createHostReads>["savedConfigs"];

/** Operations owns admission, verified installation and the durable exposure record. */
export function createStudioStart(
  controller: () => Controller,
  savedConfigs?: SavedConfigs
): Start {
  return {
    forAttempt() {
      return studioAttempt(controller, controllerRunner(), savedConfigs);
    },
  };
}

function studioAttempt(
  controller: () => Controller,
  run: typeof Effect.runPromise,
  savedConfigs?: SavedConfigs
): Observation {
  return {
    async prepare({ launchEnvelope, correlation, desiredScript, report }) {
      const {
        seed,
        gameSeed,
        worldSettings: { mapSize, playerCount },
      } = launchEnvelope;
      const options: unknown = structuredClone(launchEnvelope.setupConfig);
      if (
        desiredScript !== script ||
        playerCount === undefined ||
        !Check(setupConfig, options) ||
        (options.mapScript !== undefined && options.mapScript !== script)
      )
        throw new Error("Unsupported Studio map");
      const { savedConfig } = options;
      // A display label or slug alone can select a different file. Never turn
      // the lossy summary or a browser-supplied name into a native load.
      async function listed() {
        if (!savedConfig) return true;
        const list = await savedConfigs?.({}).catch(() => undefined);
        if (
          list?.configurations.filter(
            ({ id, displayName, fileName }) =>
              id === savedConfig.id &&
              displayName === savedConfig.displayName &&
              fileName === savedConfig.fileName
          ).length === 1
        )
          return true;
        report?.({ setupIssue: { check: "saved-config" } });
        return false;
      }
      if (!(await listed())) throw new Error("Saved configuration unavailable");
      const setup: Change["setup"] = {
        ...options,
        mapScript: script,
        mapSize,
        mapSeed: seed,
        gameSeed,
        playerCount,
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
      ) {
        report?.({ setupIssue: { check: "shell-unavailable" } });
        throw new Error("Studio shell unavailable");
      }
      const target = { ...ping.target };
      const call = { requestId, target, setup };
      const matches = (installation: Install) =>
        installation.deployedModId === STUDIO_RUN_MOD_ID &&
        installation.materialization.mapScript === desiredScript &&
        isDeepStrictEqual(installation.correlation, identity);
      const pinned = (reply: Pick<Change, "requestId" | "target">) =>
        reply.requestId === requestId && isDeepStrictEqual(reply.target, target);
      function issue(value: { check?: string; parameter?: string; playerId?: number }) {
        const { check, parameter, playerId } = value;
        if (check)
          report?.({
            setupIssue: {
              check,
              ...(parameter !== undefined ? { parameter } : {}),
              ...(playerId !== undefined ? { playerId } : {}),
            },
          });
      }
      async function inspect() {
        const read = await run(shell.setupInspect(call));
        if (read.status !== "matched" || !pinned(read)) {
          report?.({ setupIssue: { check: "setup-evidence" } });
          return;
        }
        if (read.value.kind === "observed") return read.value.evidence;
        if ("check" in read.value && read.value.check) issue(read.value);
        else
          report?.({
            setupIssue: {
              check: read.value.kind === "replaced" ? "setup-changed" : "shell-unavailable",
            },
          });
      }
      const initial = await inspect();
      if (!initial) throw new Error("Studio setup unavailable");

      return shellSetup(
        initial,
        matches,
        pinned,
        inspect,
        async (expected) => {
          if (expected.step === "saved" && !(await listed())) return { status: "refused" as const };
          const result = await run(shell.setupApply({ ...call, expected }));
          if (result.status === "matched" && pinned(result) && "check" in result.value)
            issue(result.value);
          return result;
        },
        (expected) => run(shell.hostStart({ ...call, expected })),
        // Only a pinned, accepted ready sample may enter the pre-Host checkpoint.
        ({ mapSize, playerCount, mapSeed, gameSeed, choices }) =>
          report?.({
            preHostSetup: { mapSize, playerCount, mapSeed, gameSeed, choices: choices ?? [] },
          })
      );
    },
  };
}
