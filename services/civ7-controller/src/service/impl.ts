import { implement } from "@orpc/server";
import type { Context } from "./base.js";
import { contract } from "./contract.js";

export const impl = implement(contract).$context<Context>();
export const service = impl;
