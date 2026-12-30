import type { Play } from "@civ7/play/client";
import type { ServiceClients, ServiceUse } from "@habitat-ai/sdk/service";
import { os } from "@orpc/server";
import type { Invocation } from "./model/dto/index.js";
import type { Operations } from "./model/policy/index.js";

export type Context = {
  readonly deps: ServiceClients<{ play: ServiceUse<Play> }> & { readonly operations: Operations };
  readonly scope: undefined;
  readonly config: undefined;
  readonly invocation: Invocation;
  readonly provided: Readonly<Record<string, never>>;
};
export const base = os.$context<Context>();
