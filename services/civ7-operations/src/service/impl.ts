import type { EffectContext } from "@habitat-ai/sdk/effect/context";
import "@habitat-ai/sdk/plugins/server/effect";
import { implement } from "@orpc/server";
import type { Context as ServiceContext } from "./base.js";
import { contract } from "./contract.js";
import { middleware as authorize } from "./middleware/authorize.js";

type Context = ServiceContext & { readonly "effect/context": EffectContext<never> };
export const impl = implement(contract).$context<Context>();
export const service = impl.use(authorize);
