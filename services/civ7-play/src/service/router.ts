import { impl } from "./impl.js";
import { router as attention } from "./modules/attention/router.js";
import { router as autoplay } from "./modules/autoplay/router.js";
import { router as city } from "./modules/city/router.js";
import { router as map } from "./modules/map/router.js";
import { router as notifications } from "./modules/notifications/router.js";
import { router as planning } from "./modules/planning/router.js";
import { router as session } from "./modules/session/router.js";
import { router as turn } from "./modules/turn/router.js";
import { router as unit } from "./modules/unit/router.js";

export const router = impl.router({
  attention,
  autoplay,
  city,
  map,
  notifications,
  planning,
  session,
  turn,
  unit,
});
