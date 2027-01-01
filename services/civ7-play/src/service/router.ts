import { impl } from "./impl.js";
import { router as attention } from "./modules/attention/router.js";
import { router as autoplay } from "./modules/autoplay/router.js";
import { router as begin } from "./modules/begin/router.js";
import { router as city } from "./modules/city/router.js";
import { router as map } from "./modules/map/router.js";
import { router as notifications } from "./modules/notifications/router.js";
import { router as planning } from "./modules/planning/router.js";
import { router as restart } from "./modules/restart/router.js";
import { router as returnToMenu } from "./modules/return-to-menu/router.js";
import { router as turn } from "./modules/turn/router.js";
import { router as unit } from "./modules/unit/router.js";

export const router = impl.router({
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
