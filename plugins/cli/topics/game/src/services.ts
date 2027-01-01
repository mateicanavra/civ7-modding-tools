import { filesystem } from "@civ7/filesystem/runtime";
import type { PlayReader } from "@civ7/play/client";
import type { Civ7Tuner } from "@civ7/tuner";
import { civ7Tuner } from "@civ7/tuner/runtime";
import { useService } from "@habitat-ai/sdk/plugins/cli";
import type { OclifCommandContext } from "@habitat-ai/sdk/plugins/cli/oclif";
import { requireResource } from "@habitat-ai/sdk/runtime/resources";
import type { ServiceClients, ServiceUse } from "@habitat-ai/sdk/service";
import type { Interfaces } from "@oclif/core";
import { Effect } from "effect";

export const localFiles = requireResource({
  resource: filesystem,
  reason: "Read local inventory and bounded map evidence on request.",
});
export const connection = requireResource({
  resource: civ7Tuner,
  reason: "Verify the current game target and actor before a Play invocation.",
});
export type GameServices = { play: ServiceUse<PlayReader> };
type BindReader = ServiceClients<GameServices>["play"]["withInvocation"];
export type Invocation = Parameters<BindReader>[0]["invocation"];
export type Reader = ReturnType<BindReader>;
type TurnSnapshot = NonNullable<Effect.Success<ReturnType<Reader["turn"]["check"]>>["before"]>;

export function gameServices(play: PlayReader): GameServices {
  // biome-ignore lint/correctness/useHookAtTopLevel: Habitat service selection is not a React hook.
  return { play: useService(play) };
}
export type GameContext<F extends Interfaces.FlagInput> = OclifCommandContext<{}, F, GameServices>;
export type Identify = (
  tuner: Civ7Tuner,
  action: "read"
) => Effect.Effect<{ invocation: Invocation; observedTurn: number }, Error>;
export type Observe = (
  tuner: Civ7Tuner
) => Effect.Effect<{ target: Invocation["target"]; evidence: TurnSnapshot }, Error>;
export type Endpoint = () => Effect.Effect<{ host: string; port: number }, Error>;

export function verifyActor(identify: Identify, tuner: Civ7Tuner, action: "read") {
  return identify(tuner, action).pipe(
    Effect.catch((error) =>
      Effect.succeed({
        source: "cli" as const,
        status: "not-dispatched" as const,
        reason: error.message,
      })
    )
  );
}
