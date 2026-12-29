import type { Play } from "@civ7/play/client";
import { RuntimeSchema } from "@habitat-ai/sdk/runtime/schema";
import { defineService, sealService, serviceDep } from "@habitat-ai/sdk/service";
import type { RouterContractClient } from "@orpc/contract";
import { createRouterClient } from "@orpc/server";
import type { Context } from "./service/base.js";
import { type Contract, contract } from "./service/contract.js";
import { Invocation } from "./service/model/dto/index.js";
import { Operations } from "./service/model/policy/index.js";
import type { OperationsAdapters } from "./service/model/ports/index.js";
import { router } from "./service/router.js";

export type { OperationsAdapters };
export type Client = RouterContractClient<Contract>;

export function createClient(
  options: Parameters<typeof createRouterClient<typeof router>>[1]
): Client {
  return createRouterClient(router, options);
}

export function makeCiv7Operations(play: Play, adapters: OperationsAdapters) {
  const definition = defineService({
    id: "civ7-operations",
    invocation: RuntimeSchema.fromTypeBox(Invocation),
    deps: { play: serviceDep(play) },
  });
  return sealService(definition, {
    contract,
    construct: ({ clients, deps, scope, config }) => {
      const operations = new Operations(adapters);
      return {
        kind: "service.client.construction-bound",
        serviceId: definition.id,
        withInvocation: ({ invocation }) =>
          clients.bind({
            context: (): Context => ({ deps, scope, config, provided: { operations }, invocation }),
            createNativeClient: createClient,
          }),
      };
    },
  });
}
export type Civ7Operations = ReturnType<typeof makeCiv7Operations>;
