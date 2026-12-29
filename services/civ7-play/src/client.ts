import type { RuntimeResource, RuntimeResourceValue } from "@habitat-ai/sdk/runtime/resources";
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

// Each private selection is both the managed contract and the native router.
const autoplayView = {
  autoplay: {
    status: router.autoplay.status,
    checkSettings: router.autoplay.checkSettings,
    configure: router.autoplay.configure,
    start: router.autoplay.start,
    stop: router.autoplay.stop,
  },
};

/** Civ 7 Operations owns admission and supplies the shared Controller. */
export function makePlay<R extends RuntimeResource>(
  resource: R,
  projectController: (ready: RuntimeResourceValue<R>) => Controller
) {
  const definition = defineService({
    id: "civ7-play",
    invocation: RuntimeSchema.fromTypeBox(Invocation),
    deps: { connection: resourceDep(resource) },
  });
  return sealService(definition, {
    contract: autoplayView,
    construct: ({ clients, deps, scope, config }) => {
      const controller = projectController(deps.connection);
      return {
        kind: "service.client.construction-bound",
        serviceId: definition.id,
        withInvocation: ({ invocation }) =>
          clients.bind({
            context: (): Context => ({
              deps: { controller },
              scope,
              config,
              invocation,
              provided: {},
            }),
            createNativeClient: (options) => createRouterClient(autoplayView, options),
          }),
      };
    },
  });
}
export type Play = ReturnType<typeof makePlay>;

const readerView = {
  attention: { priorities: router.attention.priorities },
  city: { ready: router.city.ready },
  map: { grid: router.map.grid, visibility: router.map.visibility },
  notifications: { current: router.notifications.current },
  planning: { previewPath: router.planning.previewPath },
  turn: { check: router.turn.check },
  unit: { ready: router.unit.ready },
};

/** Independent player reads use the host's ready Controller. */
export function makePlayReader<R extends RuntimeResource>(
  resource: R,
  projectController: (ready: RuntimeResourceValue<R>) => Controller
) {
  const definition = defineService({
    id: "civ7-play.reader",
    invocation: RuntimeSchema.fromTypeBox(Invocation),
    deps: { connection: resourceDep(resource) },
  });
  return sealService(definition, {
    contract: readerView,
    construct: ({ clients, deps, scope, config }) => {
      const controller = projectController(deps.connection);
      return {
        kind: "service.client.construction-bound",
        serviceId: definition.id,
        withInvocation: ({ invocation }) =>
          clients.bind({
            context: (): Context => ({
              deps: { controller },
              scope,
              config,
              invocation,
              provided: {},
            }),
            createNativeClient: (options) => createRouterClient(readerView, options),
          }),
      };
    },
  });
}
export type PlayReader = ReturnType<typeof makePlayReader>;
