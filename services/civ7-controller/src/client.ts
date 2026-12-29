import type { RouterContractClient } from "@orpc/contract";
import { createRouterClient } from "@orpc/server";
import type { Context } from "./service/base.js";
import type { Contract } from "./service/contract.js";
import { router } from "./service/router.js";

export type CreateClientOptions = Pick<Context, "deps">;
export type Client = RouterContractClient<Contract>;

/** Bind once inside the UI document. Look up the current document again for each invocation. */
export function createClient({ deps }: CreateClientOptions): Client {
  return createRouterClient(router, {
    context: { deps, scope: {}, config: {}, invocation: {}, provided: {} } satisfies Context,
  });
}
