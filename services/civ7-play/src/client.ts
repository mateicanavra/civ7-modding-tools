import type { RuntimeResource } from "@habitat-ai/sdk/runtime/resources";
import { RuntimeSchema } from "@habitat-ai/sdk/runtime/schema";
import { defineService, resourceDep, sealService } from "@habitat-ai/sdk/service";
import type { RouterContractClient } from "@orpc/contract";
import { createRouterClient } from "@orpc/server";
import { Context as NativeContext } from "effect";
import type { Context } from "./service/base.js";
import type { Contract } from "./service/contract.js";
import { Invocation } from "./service/model/dto/index.js";
import type { Controller } from "./service/model/ports/index.js";
import { router } from "./service/router.js";

export type { Controller };

export type Client = RouterContractClient<Contract>;
export type CreateClientOptions = Pick<Context, "deps" | "invocation">;

export function createClient({ deps, invocation }: CreateClientOptions): Client {
  return createRouterClient(router, {
    context: {
      deps,
      invocation,
      scope: undefined,
      config: undefined,
      provided: {},
      "effect/context": NativeContext.empty(),
    },
  });
}

function captureInvocation(invocation: Invocation): Invocation {
  return {
    ...invocation,
    target: { ...invocation.target },
    permissions: [...invocation.permissions],
  };
}

/** Civ 7 Operations owns admission and supplies the shared Controller. */
export function makePlay<Ready>(
  resource: RuntimeResource<string, Ready>,
  projectController: (ready: Ready) => Controller
) {
  const definition = defineService({
    id: "civ7-play",
    invocation: RuntimeSchema.fromTypeBox(Invocation),
    deps: { connection: resourceDep(resource) },
  });
  return sealService(definition, {
    view: {
      session: {
        begin: router.session.begin,
        restart: router.session.restart,
        returnToMenu: router.session.returnToMenu,
      },
      autoplay: {
        status: router.autoplay.status,
        checkSettings: router.autoplay.checkSettings,
        configure: router.autoplay.configure,
        start: router.autoplay.start,
        stop: router.autoplay.stop,
      },
    },
    project: ({ deps }) => ({
      deps: { controller: projectController(deps.connection) },
      scope: undefined,
      config: undefined,
    }),
    captureInvocation,
  });
}
export type Play = ReturnType<typeof makePlay>;

/** Independent player reads use the host's ready Controller. */
export function makePlayReader<Ready>(
  resource: RuntimeResource<string, Ready>,
  projectController: (ready: Ready) => Controller
) {
  const definition = defineService({
    id: "civ7-play.reader",
    invocation: RuntimeSchema.fromTypeBox(Invocation),
    deps: { connection: resourceDep(resource) },
  });
  return sealService(definition, {
    view: {
      attention: { priorities: router.attention.priorities },
      city: { ready: router.city.ready },
      map: {
        grid: router.map.grid,
        summary: router.map.summary,
        visibility: router.map.visibility,
      },
      notifications: { current: router.notifications.current },
      planning: { previewPath: router.planning.previewPath },
      turn: { check: router.turn.check },
      unit: { ready: router.unit.ready },
    },
    project: ({ deps }) => ({
      deps: { controller: projectController(deps.connection) },
      scope: undefined,
      config: undefined,
    }),
    captureInvocation,
  });
}
export type PlayReader = ReturnType<typeof makePlayReader>;
