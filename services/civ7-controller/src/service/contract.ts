import { oc } from "@orpc/contract";
import { contract as game } from "./modules/game/contract/index.js";
import { contract as instance } from "./modules/instance/contract/index.js";
import { contract as shell } from "./modules/shell/contract/index.js";

export const contract = oc.router({ game, instance, shell });
export type Contract = typeof contract;
