import { oc } from "@orpc/contract";
import { contract as autoplay } from "./modules/autoplay/contract/index.js";
import { contract as operations } from "./modules/operations/contract/index.js";
import { contract as runInGame } from "./modules/run-in-game/contract/index.js";
import { contract as saveDeploy } from "./modules/save-deploy/contract/index.js";
import { contract as session } from "./modules/session/contract/index.js";
import { contract as start } from "./modules/start/contract/index.js";
export const contract = oc.router({
  saveDeploy,
  runInGame,
  operations,
  autoplay,
  session,
  start,
});
export type Contract = typeof contract;
