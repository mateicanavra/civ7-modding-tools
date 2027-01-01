import { isDeepStrictEqual } from "node:util";
import type { createSharedController } from "@civ7/controller-link";
import type { OperationsAdapters } from "@civ7/operations/client";
import type { Effect } from "effect";
import { controllerRunner } from "./controller-runner.js";
import { readInstalledMap } from "./maps/installed-map.js";
import { shellSetup } from "./shell-setup.js";

type Controller = ReturnType<typeof createSharedController>;
type Adapter = NonNullable<OperationsAdapters["installedStart"]>;
type Start = ReturnType<Adapter["forAttempt"]>;
type Mods = Parameters<typeof readInstalledMap>[0];
type Input = Parameters<Start["prepare"]>[0];
type Target = Parameters<Start["bind"]>[0]["expectedTarget"]["target"];

/** Bind the installed selection to one shell instance and recheck it before Host. */
export function createInstalledStart(controller: () => Controller, mods: Mods): Adapter {
  return { forAttempt: () => installedAttempt(controller, mods, controllerRunner()) };
}

function installedAttempt(
  controller: () => Controller,
  mods: Mods,
  run: typeof Effect.runPromise
): Start {
  async function observe(
    { requestId, modId, mapSeed, gameSeed, mapSize }: Input,
    mapScript: string,
    original?: Target
  ) {
    const { instance, shell } = controller();
    const ping = await run(instance.ping({ requestId, realm: "shell" }));
    if (
      ping.status !== "matched" ||
      ping.requestId !== requestId ||
      ping.value.kind !== "shell" ||
      ping.target.realm !== "shell"
    )
      return null;
    const target: Target = { ...ping.target, realm: "shell" };
    if (original && !isDeepStrictEqual(original, target)) return null;
    const call = { requestId, target, setup: { modId, mapScript, mapSize, mapSeed, gameSeed } };
    const pinned = (reply: { requestId: string; target: unknown }) =>
      reply.requestId === requestId && isDeepStrictEqual(reply.target, target);
    async function sample() {
      const read = await run(shell.namedInspect(call));
      if (read.status === "matched" && pinned(read)) return read.value;
    }
    const first = await sample();
    if (!first || first.kind === "replaced") return null;
    if (first.kind === "refused") {
      // Older Controllers can identify the refusal without naming the failed check.
      const reason =
        "check" in first && typeof first.check === "string" ? first.check : "shell-unavailable";
      return { kind: "refused" as const, reason };
    }
    async function inspect() {
      const next = await sample();
      if (next?.kind === "observed") return next.evidence;
    }
    return { kind: "observed" as const, call, initial: first.evidence, inspect, pinned, shell };
  }
  return {
    read: (selection) => readInstalledMap(mods, selection),
    async prepare(input, mapScript) {
      const read = await observe(input, mapScript);
      return read?.kind === "observed" ? read.call.target : read;
    },
    async bind(input, mapScript, verify) {
      const read = await observe(input, mapScript, input.expectedTarget.target);
      if (read?.kind !== "observed") return null;
      const { call, initial, inspect, pinned, shell } = read;
      const { apply, hostStart } = shellSetup(
        initial,
        verify,
        pinned,
        inspect,
        (expected) => run(shell.namedApply({ ...call, expected })),
        (expected) => run(shell.namedHost({ ...call, expected }))
      );
      return {
        ...(apply ? { apply: () => apply(undefined) } : {}),
        hostStart: () => hostStart(undefined),
      };
    },
  };
}
