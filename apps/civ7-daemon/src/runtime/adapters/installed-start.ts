import { isDeepStrictEqual } from "node:util";
import type { createSharedController } from "@civ7/controller-link";
import type { OperationsAdapters } from "@civ7/operations/client";
import { Effect } from "effect";
import { readInstalledMap } from "./maps/installed-map.js";
import { shellSetup } from "./shell-setup.js";

type Controller = ReturnType<typeof createSharedController>;
type Start = NonNullable<OperationsAdapters["installedStart"]>;
type Input = Parameters<Start["prepare"]>[0];
type Target = NonNullable<Awaited<ReturnType<Start["prepare"]>>>;

/** Bind the installed selection to one shell instance and recheck it before Host. */
export function createInstalledStart(
  controller: () => Controller,
  mods: Parameters<typeof readInstalledMap>[0]
): Start {
  async function observe(
    { requestId, modId, mapSeed, gameSeed, mapSize }: Input,
    mapScript: string,
    original?: Target
  ) {
    const { instance, shell } = controller();
    const ping = await Effect.runPromise(instance.ping({ requestId, realm: "shell" }));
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
    async function inspect() {
      const read = await Effect.runPromise(shell.namedInspect(call));
      if (read.status === "matched" && pinned(read) && read.value.kind === "observed")
        return read.value.evidence;
    }
    const initial = await inspect();
    return initial ? { call, initial, inspect, pinned, shell } : null;
  }
  return {
    read: (selection) => readInstalledMap(mods, selection),
    async prepare(input, mapScript) {
      return (await observe(input, mapScript))?.call.target ?? null;
    },
    async bind(input, mapScript, verify) {
      const read = await observe(input, mapScript, input.expectedTarget.target);
      if (!read) return null;
      const { call, initial, inspect, pinned, shell } = read;
      const { apply, hostStart } = shellSetup(
        initial,
        verify,
        pinned,
        inspect,
        (expected) => Effect.runPromise(shell.namedApply({ ...call, expected })),
        (expected) => Effect.runPromise(shell.namedHost({ ...call, expected }))
      );
      return {
        ...(apply ? { apply: () => apply(undefined) } : {}),
        hostStart: () => hostStart(undefined),
      };
    },
  };
}
