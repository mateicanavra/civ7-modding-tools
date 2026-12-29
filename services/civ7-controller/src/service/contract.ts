import { oc } from "@orpc/contract";
import { contract as game } from "./modules/game/contract/index.js";
import { contract as instance } from "./modules/instance/contract/index.js";

export const contract = oc.router({ game, instance });
export type Contract = typeof contract;
