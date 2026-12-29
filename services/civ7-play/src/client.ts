import type { RuntimeResource, RuntimeResourceValue } from "@habitat-ai/sdk/runtime/resources";
import { RuntimeSchema } from "@habitat-ai/sdk/runtime/schema";
import { defineService, resourceDep, sealService } from "@habitat-ai/sdk/service";
import type { RouterContractClient } from "@orpc/contract";
import { createRouterClient } from "@orpc/server";
import { Context as NativeContext } from "effect";
import type { Context } from "./service/base.js";
import { type Contract, contract } from "./service/contract.js";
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

/** The selected host projects its ready connection. Play never acquires a connection itself. */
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
    contract,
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
            createNativeClient: (options) => createRouterClient(router, options),
          }),
      };
    },
  });
}
export type Play = ReturnType<typeof makePlay>;
