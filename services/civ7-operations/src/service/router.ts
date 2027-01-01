import { impl } from "./impl.js";
import { router as autoplay } from "./modules/autoplay/router.js";
import { router as exit } from "./modules/exit/router.js";
import { router as operations } from "./modules/operations/router.js";
import { router as runInGame } from "./modules/run-in-game/router.js";
import { router as saveDeploy } from "./modules/save-deploy/router.js";
import { router as session } from "./modules/session/router.js";
import { router as start } from "./modules/start/router.js";
export const router = impl.router({
  saveDeploy,
  runInGame,
  operations,
  autoplay,
  session,
  exit,
  start,
});
