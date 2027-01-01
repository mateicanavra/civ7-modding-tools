import { impl } from "./impl.js";
import { router as autoplay } from "./modules/autoplay/router.js";
import { router as begin } from "./modules/begin/router.js";
import { router as operations } from "./modules/operations/router.js";
import { router as restart } from "./modules/restart/router.js";
import { router as returnToMenu } from "./modules/return-to-menu/router.js";
import { router as runInGame } from "./modules/run-in-game/router.js";
import { router as saveDeploy } from "./modules/save-deploy/router.js";
import { router as start } from "./modules/start/router.js";
export const router = impl.router({
  saveDeploy,
  runInGame,
  operations,
  autoplay,
  start,
  begin,
  restart,
  returnToMenu,
});
