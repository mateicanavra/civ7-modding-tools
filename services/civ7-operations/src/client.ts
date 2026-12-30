import type { Play } from "@civ7/play/client";
import { RuntimeSchema } from "@habitat-ai/sdk/runtime/schema";
import { defineService, sealService, serviceDep } from "@habitat-ai/sdk/service";
import type { RouterContractClient } from "@orpc/contract";
import { createRouterClient } from "@orpc/server";
import type { Context } from "./service/base.js";
import type { Contract } from "./service/contract.js";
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

// Register the daemon's drain once, before the SDK projects any ready binding.
function makeProjection(adapters: OperationsAdapters) {
  const operations = new Operations(adapters);
  return ({ deps }: { deps: Pick<Context["deps"], "play"> }) => ({
    deps: { play: deps.play, operations },
    scope: undefined,
    config: undefined,
  });
}

export function makeCiv7Operations(play: Play, adapters: OperationsAdapters) {
  const definition = defineService({
    id: "civ7-operations",
    invocation: RuntimeSchema.fromTypeBox(Invocation),
    deps: { play: serviceDep(play) },
  });
  return sealService(definition, {
    view: router,
    project: makeProjection(adapters),
    captureInvocation: ({ actor }) => ({ actor }),
  });
}
export type Civ7Operations = ReturnType<typeof makeCiv7Operations>;
