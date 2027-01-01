import { oc } from "@orpc/contract";
import { contract as attention } from "./modules/attention/contract/index.js";
import { contract as autoplay } from "./modules/autoplay/contract/index.js";
import { contract as begin } from "./modules/begin/contract/index.js";
import { contract as city } from "./modules/city/contract/index.js";
import { contract as map } from "./modules/map/contract/index.js";
import { contract as notifications } from "./modules/notifications/contract/index.js";
import { contract as planning } from "./modules/planning/contract/index.js";
import { contract as restart } from "./modules/restart/contract/index.js";
import { contract as returnToMenu } from "./modules/return-to-menu/contract/index.js";
import { contract as turn } from "./modules/turn/contract/index.js";
import { contract as unit } from "./modules/unit/contract/index.js";

export const contract = oc.router({
  attention,
  autoplay,
  begin,
  city,
  map,
  notifications,
  planning,
  restart,
  returnToMenu,
  turn,
  unit,
});
export type Contract = typeof contract;
